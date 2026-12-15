# Evaluating Roadvant

This is a [source-available portfolio project](LICENSE). Feedback on design decisions, accessibility and reproducible bugs is welcome. Please discuss proposed changes with the maintainer before submitting code. Report sensitive issues [privately](SECURITY.md).

## Review the code

Start with the [product guide](docs/FEATURES.md) and [architecture](docs/engineering/architecture.md). The [engineering conventions](docs/engineering/conventions.md) explain tenant isolation, API contracts and testing. The [API guide](apps/api/README.md) covers background jobs and data storage.

## Run locally

Use Node 24 or newer, pnpm 12.14.0, Make and Docker Compose. In a fresh checkout run the following from the repository root. Keep existing environment files if you have already set them up.

```sh
pnpm install --frozen-lockfile
cp -n apps/api/.env.template apps/api/.env
cp -n apps/web/.env.template apps/web/.env
chmod 600 apps/api/.env apps/web/.env
```

Fill in the blank fields in `apps/api/.env` locally with a password manager.

- Generate independent 48-character alphanumeric values for `BETTER_AUTH_SECRET`, `POSTGRES_PASSWORD`, `REDIS_PASSWORD` and `OBJECT_STORAGE_SECRET_ACCESS_KEY`. Leave the connection URL variables intact so they expand from these values.
- Choose a local MinIO access ID for `OBJECT_STORAGE_ACCESS_KEY_ID`. Generate a separate 20-character administrator password with uppercase and lowercase letters, digits and a symbol such as `!`. Avoid dollar signs because the environment loader expands them.
- The API requires Google and Facebook client IDs and secrets. For email-only evaluation, use independent nonempty dummy values for those four fields and skip social sign-in. Leave optional integrations and the seed password blank.
- The development API and Compose ports default to loopback. Use a fresh local database and synthetic records only.

```sh
make start-local
# Wait for PostgreSQL to be ready.
pnpm db:migrate
pnpm dev
```

Open http://localhost:5173 and sign in with the configured administrator credentials. MailHog is available at http://localhost:8025. The optional [demo seed](docs/seed-data.md) resets the database. Stop the development process and run `make stop-local` when done.

## Verify changes

Run `pnpm check`, `pnpm check-types` and the relevant package tests, for example `pnpm --filter @roadvant/api test`. Describe the behavior, revision and checks when sharing feedback. Keep private data out of screenshots and logs.
