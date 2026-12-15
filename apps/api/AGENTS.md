# AGENTS.md — `@roadvant/api` playbook

Pattern guide for the NestJS backend, auto-loaded when working under `apps/api/`. It states the conventions to follow and points at the reference implementation for each — **the code is the tutorial; read the referenced file rather than trusting a snippet here.** Root `AGENTS.md` covers monorepo concerns and the end-to-end type contract, and [docs/engineering/conventions.md](../../docs/engineering/conventions.md) covers how code reads; for general library API questions use Context7, not this file.

Stack: NestJS + `nestjs-zod` (Zod-derived DTOs) + Drizzle ORM + Better Auth. Alias `@/*` → `src/*`. Every request/response shape is a Zod schema turned into a DTO — never hand-write validation logic or response interfaces.

## 1. Vertical slices

Organize by feature (business capability), not by technical layer. Everything a feature needs lives in one module folder under `src/<feature>/`. Reference: `src/users/`.

- One folder = one feature module = one bounded responsibility. A newcomer should understand a feature by opening a single directory.
- **No global `controllers/` / `services/` / `dtos/` buckets.** Layers are colocated _inside_ the slice, not spread across the tree.
- A slice depends on another slice only through that slice's **module + service** (its public surface) — never by reaching into its `dto/`, repository, or private helpers. If two slices need the same thing, promote it to `common/` (§8) on the **second** use, not in anticipation (YAGNI).
- Cross-cutting infrastructure (db, redis, logger, throttler, health, auth) is not a feature — it lives in `core/` (§8) and is imported by features.

## 2. Feature module anatomy

A slice grows this set of files as needed. Reference: `src/organizations/` (the fullest example); `src/users/` for one without a foreign boundary.

```
src/<feature>/
  <feature>.module.ts      # wires controllers + providers; the slice's public surface
  <feature>.controller.ts  # HTTP layer only (§4)
  <feature>.service.ts     # business logic + orchestration (§5)
  <feature>.repository.ts  # every Drizzle query the slice runs (§5)
  <feature>.schema.ts      # entity + response Zod schemas (§3)
  <feature>.adapter.ts     # only when a third party's shape must be restated (§6)
  dto/
    <action>.dto.ts        # request + response DTOs per action, from Zod (§3)
```

- **File naming**: [conventions — Naming](../../docs/engineering/conventions.md#naming).
- **Each module declares its own `controllers` and `providers`** and exports only what other slices legitimately consume (usually just the service). Register the module in `AppModule`.
- **A large slice is composed of sub-modules**, one per sub-folder, with the slice's module importing them and holding only the workflows that span several. Reference: `src/deliveries/` (module map and the rules for breaking a cycle in its README). Never use `forwardRef`; a repository stays private to its folder (enforced by lint).
- When a slice outgrows its files ([conventions — Size and shape](../../docs/engineering/conventions.md#size-and-shape)), lifting the queries into a `<feature>.repository.ts` (§5) is usually the first cut; past that, split the service along sub-responsibility lines (e.g. reads vs. writes) rather than growing one god-service.

## 3. Zod schemas → DTOs (the validation contract)

A DTO is a Zod schema wrapped with `createZodDto` — never a bare class with decorators. The cross-app contract rules (Zod as the source of truth, separate request/response/persistence schemas, inferred types) are in [conventions — Contracts](../../docs/engineering/conventions.md#contracts). References: `src/users/user.schema.ts`, `src/users/dto/find-all-users.dto.ts`.

- **A response schema is an allow-list, not a mirror of the table** ([conventions — Security](../../docs/engineering/conventions.md#security-and-tenancy)). Existing table-derived schemas are not the convention for new or refactored contracts.
- **Per-action DTOs** (`dto/<action>.dto.ts`): define the request schema (query/params/body) and the response schema, then wrap each: `export class XxxDto extends createZodDto(xxxSchema) {}`.
- Services and repositories use the inferred type: `export type IXxx = z.infer<typeof xxxSchema>`.
- **Annotate handlers with the `*Input` type** (`z.input<typeof responseSchema>`, exported from the DTO file). That is what type-checks a handler against its contract at compile time; `@ZodResponse` alone only catches drift at runtime. Reference: `src/organizations/organizations.controller.ts`.
- **Coerce inbound primitives** at the edge (`z.coerce.number().default(1)` for query strings) so the service receives real types.
- One DTO file per action keeps request + response colocated with the operation that owns them.

## 4. Controllers — thin HTTP adapters

Controllers translate HTTP ↔ domain and nothing more. Reference: `src/users/users.controller.ts`.

- Bind DTOs at the boundary: `@Query()`/`@Param()`/`@Body()` typed with the request DTO — the global validation pipe (§7) parses and rejects bad input before your handler runs.
- Annotate every response with `@ZodResponse({ status, type, description })` so the OpenAPI spec and the generated client stay accurate (root `AGENTS.md`: the type contract). The response DTO _is_ the contract.
- **No business logic in controllers** — call the service and return its result; the response schema serializes it (§6). If a handler is doing conditionals, loops or data-shaping, that belongs in the service or the query.
- Keep authorization decorators on the handler or controller, not buried in the service ([conventions — Security](../../docs/engineering/conventions.md#security-and-tenancy)).

## 5. Services & repositories — business logic and data access

The split runs along one line: a **repository** knows how to read and write rows; a **service** decides what that means and when. References: `src/organizations/organizations.service.ts` + `src/organizations/organizations.repository.ts`.

### Services

- Inject dependencies through the constructor (the slice's repository, other slices' services by type). Services are the reusable unit shared _across_ slices — controllers are not.
- Accept and return **domain/entity types** (Drizzle `$inferSelect`, inferred Zod types), not HTTP DTOs or `Request`/`Response`. A service must be callable outside an HTTP context (jobs, seeds, other services).
- Own the decisions: invariants, ordering, and what a missing row means. Throw NestJS `HttpException` subclasses (`NotFoundException`, `ConflictException`, …) for expected failures — let the global filter (§7) format them. Don't return `null` sentinels the controller must re-interpret.
- Use concrete, named domain exceptions from the owning feature's `*.exceptions.ts` for business-rule failures; keep status and message in the exception class rather than constructing generic NestJS exceptions inline. Reuse an existing exception only when its meaning and response match. Keep missing/foreign-resource responses indistinguishable where ownership must be hidden. Transaction misuse and impossible persistence results use named `Error` subclasses and remain server faults; do not turn them into client errors. Framework validation errors can propagate from the validation boundary unchanged.
- Own the transaction boundary (below). No Drizzle imports.

### Repositories

- `<feature>.repository.ts` is the only place that speaks Drizzle. One method per query, named for intent (`findOwnerMembership`, `findOtherWithSlug`), returning rows as they come back.
- **No `HttpException`s and no policy.** A repository returns `undefined` for a missing row; deciding that this is a 404 is the service's job. A delete returns what it removed (`.returning(...)`) so the service can tell "gone" from "was never there".
- **Select the shape you mean.** Project the columns the response needs rather than selecting whole tables and trimming afterwards, and select a joined entity as a nested object — Drizzle collapses it to `null` when a `leftJoin` misses, which is the shape the schema already describes (§6). This is what removes the need for a mapper.
- Keep the query shape close to the table, and push filtering/pagination/sorting into the query rather than post-fetch JS. SQL-building helpers (`buildFilters`) stay module-level in the repository file, composed from the shared fragments in `common/database/query-filters.ts`.
- Inject `TransactionHost<DrizzleTransactionAdapter>` (type from `core/database/database.provider.ts`) via `@Inject(TransactionHost)` — `TxHost` is a type alias and erases at runtime, so it cannot be the DI token. A repository does not use `@InjectDb()`.
- A slice writes only its own tables. Joining another slice's table for a read is fine (the organizations repository joins `users` for the owner); writing it is not — go through that slice's service.

### Transactions

Wired once in `core/cls/cls.module.ts` — `nestjs-cls` + `@nestjs-cls/transactional` + the Drizzle adapter — so writes that must land together are a declaration rather than a plumbing exercise:

- Normally mark the service method `@Transactional()`. Every query it runs, including those inside the repositories it calls, joins that transaction — no handle is threaded through any signature.
- Delivery assignment/tracking lifecycle writes use `DeliveryTransactionsService.withLockedDelivery` as the outermost service boundary. It acquires affected driver locks in order before delivery/assignment/session locks, rechecks the affected drivers, and rolls back before retrying a changed snapshot. A surrounding `@Transactional()` would prevent those retries from releasing all locks. Keep this coordination in services, never controllers, and keep external effects outside retried callbacks.
- `DeliveriesService.complete` and `cancel` are composed inside that boundary by broker response and driver-command services; they do not open their own transaction. They guard transaction presence, while callers remain responsible for acquiring the correct delivery/driver locks. Keep the lifecycle write and its response read or command outcome in that same transaction.
- `TransactionHost#tx` falls back to the pooled connection when nothing is open, so the same repository method works inside and outside a transaction. Repositories never open one.
- Gotcha: a type referenced in a `@Transactional()` method's signature must be imported with `import type` (`isolatedModules` + `emitDecoratorMetadata`).

## 6. Adapters — foreign boundaries only

**There is no mapper layer, and adding one back needs a reason.** Three jobs usually hide behind that word, and here two of them are already done elsewhere:

| Job | Who does it |
| --- | --- |
| Hide internal columns | The response schema — `z.object` strips unknown keys, and §3's explicit fields form the allow-list. |
| `Date` → ISO string | `isoDateTimeSchema` (`common/schemas/date.schema.ts`), applied by the global `ZodSerializerInterceptor`. |
| Shape a joined row | The repository — select the shape you mean (`OWNER_COLUMNS` in `organizations.repository.ts`) instead of selecting wide and trimming after. |

A hand-written pass-through on top of those is ceremony: it costs a file and a test, and because it spreads the row it gates nothing.

What does earn a file is an **anti-corruption layer** — restating a third party's shape as the row this API owns. Reference: `src/organizations/organizations.adapter.ts`, which reconciles Better Auth's view of an organization (`metadata` parsed to an object, absent keys instead of `null`) with the table.

- Name it for the direction it converts (`fromBetterAuthOrganization`), return the **inferred entity type**, and keep it pure — no I/O, no async.
- It belongs at the boundary it adapts: the **service** calls it right where the third-party call is made, so nothing downstream ever sees the foreign shape. It is not a step the controller performs on the way out.
- A mapper would become the right call if a real domain model ever diverges from the DB row. Until then, the schema is the serialization boundary.

## 7. Validation, serialization & errors (global)

Wire these once, globally, so every slice inherits them. Reference: `src/app.module.ts`, `src/common/filters/`.

- **Global request validation**: a `ZodValidationPipe` validates all DTO-typed inputs — malformed requests never reach handlers.
- **Global response serialization**: a `ZodSerializerInterceptor` validates outgoing responses against the `@ZodResponse` DTO, catching accidental over-exposure or shape drift at runtime.
- **Global exception filter**: normalizes errors into a consistent JSON body and logs serialization failures. Add cross-cutting concerns (logging, timing) as interceptors/filters, not inline in handlers.
- **Idempotent creates**: a POST that creates a record or sends a message carries `@IdempotentRoute()` (`common/decorators/idempotent-route.decorator.ts`). A client that repeats the same `Idempotency-Key` gets the first response replayed (`Idempotent-Replayed: true`) instead of a duplicate; the same key with a different body is a 422. Only 2xx responses are stored, so a refused create runs again on retry. Never add it to a route whose response carries a secret shown once (the tracking link URL): the response would be stored in plain text. Keys are optional and scoped per user and active organization; records live in Postgres (`core/idempotency/`). Routes that already dedupe on a client-supplied id (`commandId`, `fileId`) or a natural unique key don't need it.
- **Config/env**: all env vars are validated once with Zod at startup (`src/env.ts`) and imported as the typed `env` object.

### Startup, routing & shutdown

- **Routing is configured in exactly one place**: `common/bootstrap/configure-routing.ts` sets the `api` prefix and URI versioning, and both `main.ts` and `generate-openapi.ts` call it. The OpenAPI document records whatever prefix and version are configured, so configuring them in only one of the two would generate a client for paths the server never serves. `common/openapi/build-document.ts` is the same idea for the document itself.
- **Controllers live under `/api/v1/`.** Better Auth is mounted as middleware, not a controller, so it is unversioned at `/api/auth/`. Operational endpoints (`health/`) are `VERSION_NEUTRAL` — a probe shouldn't have to track the API's version.
- **Connections come from dependency injection.** `createDatabase()` and `createRedis()` (`core/database/database.provider.ts`, `core/redis/redis.provider.ts`) back factory providers; inject them with `@InjectDb()` and `@InjectRedis()` (repositories use `TransactionHost`, §5). Nothing imports a connection directly. Each has a `*.lifecycle.ts` `OnApplicationShutdown` provider that closes it, which is what makes `enableShutdownHooks()` in `main.ts` meaningful — without them a `SIGTERM` severs in-flight queries and leaves the process lingering. Better Auth is constructed by `createAuth` (`auth/auth.config.ts`, composed from the `auth/auth-*.ts` files) through `AuthModule.forRootAsync`, with the database handle and its email producer injected by Nest. Command-line scripts (schema generation through `auth/auth.cli.ts`, the seed) use `core/database/cli-database.ts`; the CLI auth instance creates no queue connection and rejects OTP/reset delivery. Tests use their own connections from `test/helpers/test-database.ts` and `test-redis.ts`; to change what the app under test sees, get its handle with `app.get(DATABASE_CONNECTION)`.
- **Bootstrap work belongs in a provider with `OnApplicationBootstrap`, and must be awaited** — never a floating promise in a module constructor. Catch and log failures so a seeding problem can't take the process down silently (reference: `auth/initial-admin.service.ts`).

## 8. Cross-cutting code: `core/` vs `common/`

Not everything is a feature. Two buckets:

| Location | Holds |
| --- | --- |
| `core/<infra>/` | stateful infrastructure modules — `database/`, `redis/`, `cls/`, `logger/`, `throttler/`, `health/`, `queue/`, `organization-lock/`. Each a NestJS module, imported by features. |
| `common/` | stateless shared building blocks — `filters/` (exception filters), `schemas/` (reusable Zod like `password.schema.ts`, `pagination.schema.ts`), `database/` (SQL fragments), `decorators/`, `bootstrap/` + `openapi/` (startup wiring shared by `main.ts` and `generate-openapi.ts`), guards, pipes. No feature-specific logic. |
| `auth/` | authentication config/wiring (Better Auth), plus bootstrap that is auth's business (`initial-admin.service.ts`) — infrastructure, not a CRUD feature. |

A helper earns a place here only when a **second** slice needs it. Until then it stays inside its slice. There is no `shared/` bucket — these three are the whole taxonomy.

### Customer scope (teams)

Members set to Team customers see only their teams' customers. The rule lives once in `teams/customer-scope/customer-scope.sql.ts`; the global `CustomerScopeModule` provides the guard. Record routes under `deliveries` and `customers` carry `@RequireDeliveryInScope(param)` or `@RequireCustomerInScope(param)` (404 outside the scope); list and aggregate routes use `@WithCustomerScope()` and pass `@ActiveCustomerScope()` down to a repository that adds `customerInScope(scope, column)`. `customer-scope.coverage.test.ts` fails when a delivery or customer route has no scope. How to scope a new route or query, and what stays unscoped on purpose: [teams README](src/teams/README.md).

## 9. Testing

Two suites, split by what they can prove. `pnpm test` is unit; `pnpm test:e2e` is the contract.

### Unit (`*.test.ts`, colocated)

- Test the decisions: a service against a mocked repository, an adapter or filter directly. References: `src/organizations/organizations.service.test.ts`, `src/organizations/organizations.adapter.test.ts`, `src/common/filters/api-exception.filter.test.ts`.
- A slice's tests live inside the slice, same as its code.
- Mock the repository as plain `vi.fn()`s with type parameters (the lint rule requires them). Give a default only to the "found" cases and leave the rest bare — `undefined` is what the repository returns for a miss, so not-found branches need no setup, and `mockReset()` puts a defaulted one back.
- `@Transactional()` resolves a `TransactionHost` from a static registry that only exists once the app is bootstrapped, so a unit test must mock the decorator to a no-op (see the top of the service test). What it guarantees is proven in e2e instead.

### E2E (`test/e2e/**/*.e2e-test.ts`)

Real HTTP against the real app on throwaway Postgres and Redis containers. Tests are grouped under `test/e2e/` by API feature/module. Reference: `test/e2e/organizations/organizations.e2e-test.ts`. Requires a running container runtime (Docker or Podman — `global-setup.ts` finds either).

- Assert what only a full stack can: authorization is enforced (401 vs 403 vs 200), validation rejects malformed input with field-level issues, `@ZodResponse` shapes hold on the wire, and `@Transactional()` really rolls a failed multi-step write back.
- **`process.env` must be set before the app is imported.** `env.ts` validates on import and both clients are constructed at module load, so `test/setup-env.ts` (a `setupFile`) writes the container details and the test imports `AppModule` **dynamically inside `beforeAll`** — a static import would be hoisted above the setup and connect to the wrong host.
- The schema is provisioned by `drizzle-kit push` against the container, the same command that updates a dev database, so the tests run against the schema the app actually imports.
- The suite signs in as the account `InitialAdminService` creates on bootstrap rather than minting one behind the API's back.
- Throttler limits are relaxed under `NODE_ENV=test` (`core/throttler/throttler.options.ts`) — the guard still runs, but the real ceiling would (correctly) treat the suite as abuse and lock out every test after it.

## 10. Guardrails

- **Controllers thin, services rich, repositories dumb, adapters pure.** Business logic never lives in a controller, a repository, a DTO, or an adapter.
- **Drizzle stays in the repository, and `@Transactional()` stays on the service.** Never hand a transaction handle down through method signatures.
- Compilation uses SWC with `typeCheck: false` — run `pnpm --filter @roadvant/api check-types` separately before calling a change done, and `pnpm check` for lint.
- Import via the `@/*` alias, not deep relative paths, for anything outside the current slice.
- Contracts, authorization, tenancy, errors and logging: [docs/engineering/conventions.md](../../docs/engineering/conventions.md).

### Official Nest skills

The `nestjs`, `nestjs-feature`, `nestjs-testing` and `nestjs-production` skills (from `nestjs/agent-skills`, pinned in `skills-lock.json`) are general Nest 12 guidance. Where they disagree with this playbook, this playbook wins:

- **Validation**: request and response shapes are nestjs-zod DTOs (`createZodDto`, `@ZodResponse`, the global `ZodValidationPipe`, §3), never `@Body({ schema })`, `StandardSchemaValidationPipe` or class-validator. The DTOs are what give the generated client its named types.
- **Errors**: named exceptions from the slice's `*.exceptions.ts` (§5), not bare `NotFoundException`s.
- **Modules and imports**: CommonJS built by SWC with the `@/*` alias; no `.js` suffixes on imports.
- **Tests**: `*.test.ts` and `*.e2e-test.ts` with the shared containers of §9, not `*.spec.ts` or a database per file.
- **Auth and data**: Better Auth and the Drizzle provider in `core/database/`, not `@nestjs/authentication` or `@nestjs/drizzle` (their skills are deliberately not installed).
- **Observability**: don't add `@nestjs/observe` or ask to link it; it is deferred to deployment.

## Patterns to expand later

Document here as we formalize them (each grounded in a real reference): pagination/list-envelope response shape, domain events.

**Background jobs** (reference: `src/deliveries/routing/`): a `*.queue.ts` producer adds jobs with `attempts`, `backoff` and `removeOnComplete`; a `*.processor.ts` extends `LoggedWorkerHost` and sets `concurrency`; worker-only providers go through `workerProviders(...)`; recurring work is a job scheduler (`scheduleRecurringJob`), never a timer. Process roles: `apps/api/README.md`.
