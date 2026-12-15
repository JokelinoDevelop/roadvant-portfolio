# Roadvant API

See [local setup](../../CONTRIBUTING.md) for credentials and dependencies.

## Database: PostgreSQL with PostGIS

The API needs PostgreSQL 18 with the PostGIS extension: geofence geometry (arrival areas, zones, distances) is decided in the database. Migrations run `CREATE EXTENSION IF NOT EXISTS postgis`, and the API refuses to start without it (`/api/health/ready` reports the installed version).

- **Local and tests**: `docker/postgres/Dockerfile` builds the image on the official `postgres` image with PGDG's PostGIS package (the official `postgis/postgis` images are amd64 only). `pnpm dev` builds it through Compose; the test suites build the same Dockerfile. The base tag and PostGIS package version are pinned together; bump both at once.
- **Production**: the hosted database must allow the `postgis` extension (most managed PostgreSQL services do, e.g. RDS, Cloud SQL, Azure, Neon, Supabase) and the migration role must be able to create it, or an administrator creates it once before the first migration.

### Upgrading an existing development database

Before starting the upgraded API, stop API and worker processes, back up the database and check for accounts with the same provider and account ID.

```sql
SELECT provider_id, account_id, count(*)
FROM accounts
GROUP BY provider_id, account_id
HAVING count(*) > 1;
```

If rows appear, resolve the provider mappings using the [Better Auth 1.7 upgrade guide](https://www.better-auth.com/docs/guides/1-7-upgrade-guide) before continuing. Run `pnpm db:migrate` from the root and restart all processes. The migration retains legacy issuer values and enforces uniqueness on the provider and account ID pair. Verify sign-in for existing accounts and new registrations.

## Connection pool and shutdown

The Postgres pool is configured explicitly (`core/database/database.provider.ts`). Every variable is optional:

| Variable | Default | Meaning |
| --- | --- | --- |
| `POSTGRES_POOL_MAX` | 10 | Connections per process |
| `POSTGRES_CONNECTION_TIMEOUT_MS` | 5000 | How long a request waits for a free connection |
| `POSTGRES_IDLE_TIMEOUT_MS` | 30000 | How long an unused connection stays open |
| `POSTGRES_STATEMENT_TIMEOUT_MS` | 15000 | Server-side limit for one statement |
| `POSTGRES_IDLE_IN_TRANSACTION_TIMEOUT_MS` | 30000 | The server ends a session idle inside an open transaction |
| `SHUTDOWN_GRACE_MS` | 5000 in production, 0 otherwise | After `SIGTERM`, readiness answers 503 this long before the server closes |

Connections identify as `application_name = roadvant-api`. A job whose statements are long by design lifts the statement timeout for its own transaction with `withStatementTimeout` (`core/database/statement-timeout.ts`); today only organization erasure does.

Idle keep-alive connections stay open 65 seconds (`main.ts`), longer than the proxies in front of the API. Swagger (`/api/swagger`) is served only outside production; the generated client comes from `pnpm generate:openapi`, not from a running server. Every response carries an `X-Request-Id`: a well-formed incoming one (8–64 letters, digits, `-` or `_`) is kept, anything else is replaced with a UUID, and the id is on the request's log line.

## Process roles and background jobs

`PROCESS_ROLE` (default `all`) decides what a process runs:

| Role | Start with | Runs |
| --- | --- | --- |
| `all` | `node dist/main.js` (or `pnpm dev`) | HTTP and every worker; local development and tests |
| `api` | `node dist/main.js` | HTTP only; it enqueues jobs but processes none |
| `worker` | `node dist/worker.js` (`pnpm start:worker`) | Queue processors and scheduled jobs; no HTTP |

Each entry point refuses the role it cannot serve. Modules register processors, reconcilers, classes that only register job schedulers, and the attention scan through `workerProviders(...)` (`core/queue/worker-providers.ts`); queue producers stay in every role.

Scheduled work is BullMQ job schedulers, never `setInterval`: each reconciler registers a recurring `reconcile` job on its feature's queue with `scheduleRecurringJob` (`core/queue/recurring-job.ts`), handled by that queue's processor, so it runs once per interval however many workers there are. The attention scan has its own `attention-scan` queue. The one timer left is the idempotency store's sweep, a cheap delete that is safe on every instance. Every processor extends `LoggedWorkerHost`, which logs a job that used up its attempts.

## Transactional outbox

Work that must follow a committed change (queueing geocoding, distances, geofence replays, driver pushes, request and approach emails, and turning delivery facts into notifications, see `src/notifications/README.md`) is recorded as an outbox message in the change's own transaction, with `OutboxWriter.add(topic, key, payload)` (`core/outbox`, `@nestjs/outbox` on Postgres). After commit the relay delivers each message to its `*.outbox-handler.ts` handlers, which only enqueue a BullMQ job and throw when they cannot, so the relay retries (10 attempts, backoff up to a minute) and a process killed between commit and enqueue loses nothing. Messages are keyed by delivery id, so a delivery's messages arrive in order; delivery is at least once, and the inbox skips a message a consumer already handled. Topics, payload schemas (ids only, with a `version`) and consumer names live in `core/outbox/outbox-topics.ts`; consumer names are permanent, because the inbox is keyed by them.

- The relay runs where workers run (`PROCESS_ROLE` `all` or `worker`) and can be switched off with `OUTBOX_RELAY=off`, as the test suites do; they call `drainOutbox(app)` (`test/helpers/outbox.ts`) when they assert queued work.
- The tables are in the `nest_outbox` schema, created by the migration `drizzle/20261123131350_nest_outbox` (the store creates them itself at startup outside production). `drizzle.config.ts` limits drizzle-kit to `public` so that push and generate leave the schema alone.
- A daily job prunes inbox records older than 30 days and dead letters older than 14. Every dead-lettered message is logged at `error` (ids and topic, no payload); `/api/health/ready` reports the relay's backlog as information and never fails on it.
- Reconcilers stay: they cover what the outbox does not (an expired claim, a lost job, retries that are the reconciler's own design).

## Docker image

`apps/api/Dockerfile`, built from the repository root:

```bash
docker build -f apps/api/Dockerfile -t roadvant-api .
```

The default target runs the API (`node dist/main.js`) as the `node` user with production dependencies only. The `migrate` target is the build stage with `drizzle-kit`, for the pre-deploy migration step (`pnpm db:migrate`); it needs the same environment as the API, because `drizzle.config.ts` validates `env.ts`. Environment files with `${...}` references must be expanded before they are passed to `docker run --env-file`.

## Local demo database seed

`pnpm db:seed` resets every PostgreSQL table before creating demo login personas, two organizations, delivery workflows, and pagination rows. It refuses to run in production and requires `POSTGRES_SEEDING=true` and a valid seed-only `SEED_DEMO_PASSWORD`.

For [demo accounts and scenarios](../../docs/seed-data.md), generate a separate 20-character password with uppercase and lowercase letters, a digit and a symbol. Store it in your local API environment only while seeding. The administrator uses its own configured credential.

The reset removes existing data and sign-in sessions. After reseeding, sign in again. If fixture creation fails after the reset starts, the database may be incomplete; fix the error and rerun the command. Better Auth currently stores sessions in PostgreSQL, so Redis availability is not required by this seed. Keep `SEED_DEMO_PASSWORD` set only for nonproduction seed runs; generate a separate value for it.

## Authentication email queue

Nest constructs Better Auth through `createAuth` and injects the auth email producer with `AuthModule.forRootAsync`; there is no process-global email binding. Schema generation (`pnpm auth:generate`) and database seeds use `auth/auth.cli.ts` with the same configuration, without starting a queue connection. That CLI instance rejects OTP/reset email delivery.

OTP and password-reset emails use the `auth-email` BullMQ queue and the existing SMTP templates. Redis must be available to enqueue these emails. The HTTP producer disables offline queuing and uses a five-second Redis connection timeout; workers keep reconnecting independently. Commands on an established connection do not currently have a timeout. Each job retains the original code or reset URL and the expiry from Better Auth's verification record; the worker uses three attempts with exponential backoff starting at 30 seconds and skips expired, replaced, or consumed credentials. Completed and exhausted jobs are removed so credentials do not remain in job history.

Better Auth catches email callback failures internally: an enqueue failure is logged safely, while its existing HTTP endpoint still returns its normal success response. Queue and SMTP errors must not log codes, reset URLs, or raw error details. This queue does not provide a PostgreSQL outbox or recover emails that could not be enqueued during a Redis outage.
