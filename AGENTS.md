# AGENTS.md

This file provides guidance to Codex when working with code in this repository.

## Reading guidance

- **How code reads** — naming, contracts, dates, errors, tenancy, logging, tests, git and common mistakes: [docs/engineering/conventions.md](docs/engineering/conventions.md). Read it before writing code.
- **Product scope and domain language**: [docs/FEATURES.md](docs/FEATURES.md).
- **App playbooks** (auto-loaded under each app): [apps/api/AGENTS.md](apps/api/AGENTS.md), [apps/web/AGENTS.md](apps/web/AGENTS.md), [apps/mobile/AGENTS.md](apps/mobile/AGENTS.md).

This file owns the monorepo overview, architecture and commands.

## Overview

Roadvant is a pnpm + Turborepo monorepo with four apps and four shared packages:

- `apps/api` — NestJS backend (`@roadvant/api`)
- `apps/web` — TanStack Start (server-rendered React) (`@roadvant/web`)
- `apps/mobile` — Expo / React Native app (`@roadvant/mobile`)
- `apps/marketing` — Astro static marketing site (`@roadvant/marketing`); it keeps its own design tokens and shares none with `apps/web`
- `packages/api-client` — type-safe API client with **auto-generated SDK code** (`@roadvant/api-client`)
- `packages/email` — React Email templates + nodemailer sender (`@roadvant/email`)
- `packages/config` — shared `tsconfig.base.json`
- `packages/shared` — shared Zod schemas and organization permission definitions (`@roadvant/shared`)

Requires Node >= 24 and pnpm (`packageManager: pnpm@12.14.0`). App and package module settings are defined in their own configs.

## The type-safe API contract (most important architecture)

API transport types flow one direction, end to end, and are **generated — never hand-written**:

1. NestJS controllers define Zod schemas via `nestjs-zod` (`createZodDto`, `@ZodResponse`).
2. `pnpm generate:openapi` builds the API and emits `packages/api-client/openapi.json`.
3. `pnpm generate:client` runs `@hey-api/openapi-ts` to regenerate `packages/api-client/src/generated/`.
4. `apps/web` and `apps/mobile` import typed SDK functions from `@roadvant/api-client` (grouped by controller tag, e.g. `Users.findAll`).

`pnpm generate:api-client` runs openapi + client in one step. `pnpm --filter @roadvant/api-client dev` runs a chokidar watcher (`watcher.js`) that regenerates automatically on changes under `apps/api/src`.

The SDK method names are stripped of the `Controller` prefix via a custom transformer in `openapi-ts.config.ts`. Rules for changing the contract and for generated files: [conventions — Contracts](docs/engineering/conventions.md#contracts).

## Common commands

Run from the repo root (Turborepo orchestrates per-package tasks):

```bash
pnpm dev               # start local Docker services, then API/web/client watcher
pnpm build             # turbo build for packages with a build script
pnpm check-types       # type-check packages with that script (tsgo; mobile uses tsc)
pnpm check             # ultracite check (lint) — read-only
pnpm fix               # ultracite fix — autofix + format
```

Mobile has no `dev` or `build` script in the root Turbo workflow. Start it separately with `pnpm --filter @roadvant/mobile start`, `android`, or `ios`. Root `dev` requires Docker Compose, Make, and `apps/api/.env`.

Target a single package with `pnpm --filter <name> <script>`, e.g. `pnpm --filter @roadvant/web dev`.

### Database (Drizzle, from root)

PostgreSQL 18 with the PostGIS extension (required in every environment, production included; see `apps/api/README.md`). Spatial columns are `geography` and all spatial SQL goes through `apps/api/src/core/database/geography.ts`.

```bash
pnpm db:push       # push schema to DB (dev)
pnpm db:generate   # generate SQL migrations
pnpm db:migrate    # apply migrations
pnpm db:studio     # Drizzle Studio
pnpm db:seed       # seed via drizzle-seed
pnpm db:pull       # introspect existing DB
pnpm db:check      # check generated migration consistency
```

### Auth

```bash
pnpm auth:generate   # regenerate Better Auth schema from apps/api/src/auth/auth.config.ts
```

### Tests (Vitest, in apps/api)

```bash
pnpm --filter @roadvant/api test              # unit tests
pnpm --filter @roadvant/api test:watch
pnpm --filter @roadvant/api test:integration  # database integration tests
pnpm --filter @roadvant/api test:e2e          # uses vitest.config.e2e.ts
pnpm --filter @roadvant/api test -- <pattern> # run a single test file / by name
```

### Backend test layers

Every test must answer the shared rule in [conventions — Tests](docs/engineering/conventions.md#tests). Read the code under test, nearby tests, and the relevant Vitest config and setup before writing a backend test. A behavior change does not require a test at every layer; choose the smallest layer that can verify the risk reliably.

- Use unit tests for business rules and service behavior, integration tests for repository queries and database constraints, and e2e tests for HTTP contracts, authentication, authorization, validation, and serialization. Move to a broader layer when a mock would hide the behavior that matters.
- Do not write tests that only repeat mock setup, assert that execution did not throw, or lock in incidental internal call order.
- Cover meaningful failure and boundary cases as well as success, especially tenant isolation, permissions, invalid input, missing records, retries, and data integrity when relevant to the change. Avoid cases added only to increase coverage.
- Keep the actual behavior being verified real. Reuse existing fixtures and reset shared state so tests remain independent.
- Run the focused test after writing it. The API scripts use `vitest run`; for integration or e2e tests, use their corresponding scripts and configs rather than the unit-test command.

Examples: `src/users/users.service.test.ts` (service), `test/integration/delivery-repositories.integration-test.ts` (database), and `test/e2e/organization-members.e2e-test.ts` (HTTP), all relative to `apps/api`.

`apps/web` also has `vitest` (Testing Library + jsdom) via `pnpm --filter @roadvant/web test`.

### Frontend test layers

The shared rule is in [conventions — Tests](docs/engineering/conventions.md#tests). For web and mobile:

- Do not mock the component's own hooks, child components, or internal implementation to make a test convenient.
- Do not test CSS class strings, DOM structure, static copy, snapshots, or behavior owned by the UI framework/component library.
- Opening or closing a dialog is worth testing only when it is part of a meaningful workflow; test the resulting operation and failure behavior, not visibility alone.
- Purely visual changes do not require jsdom tests. Verify them with browser inspection or visual regression testing when the visual contract is important.
- Keep non-trivial schema and pure-function tests for meaningful edge cases; do not test simple wiring or restate the implementation.

## Backend architecture (`apps/api`)

- **Compilation**: `nest build` with the **SWC** builder (`nest-cli.json`, `.swcrc`) — fast, `typeCheck: false`, so run `check-types` separately. Path alias `@/*` → `src/*`.
- **Module layout**: `src/core/*` holds cross-cutting infra modules (`database`, `logger`, `throttler`, `redis`, `cls`, `health`, `queue`, `organization-lock`), each a NestJS module; feature modules live at `src/<feature>` (e.g. `users`). `src/common/*` holds shared filters/schemas.
- **Config/env**: all env vars are validated once in `src/env.ts` via `@t3-oss/env-core` + Zod and imported as `env` from `@/env`.
- **Database**: Drizzle ORM over `node-postgres`. `createDatabase()` in `src/core/database/database.provider.ts` backs the injected connection (`@InjectDb()`); nothing imports a module-level `db`. Feature repositories inject `TransactionHost<DrizzleTransactionAdapter>` and query through `txHost.tx`; `CoreClsModule` configures transaction propagation, and `@Transactional()` scopes multi-step operations. Schemas are in `src/core/database/schemas/` (`auth.table.ts`, `relations.ts`, barrel `index.ts`); `drizzle.config.ts` points at the schemas barrel.
- **Auth**: Better Auth (`src/auth/auth.config.ts`) via `@thallesp/nestjs-better-auth`, with Drizzle adapter, database-backed sessions, email/password and Google sign-in, email OTP, admin, organization, OpenAPI, and Expo plugins. Redis secondary session storage is currently commented out. `main.ts` sets `bodyParser: false` (required by Better Auth).
- **Validation/serialization**: global `ZodValidationPipe` (requests) and `ZodSerializerInterceptor` (responses) registered in `app.module.ts`. Define request/response shapes as `createZodDto(...)` classes; annotate responses with `@ZodResponse`. A `HttpExceptionFilter` logs Zod serialization errors.
- **Feature convention** (see `src/users`): `*.controller.ts` handles HTTP/DTO mapping, `*.service.ts` owns business rules, `*.repository.ts` owns Drizzle queries, and `policies/*.policy.ts` owns authorization rules. DTOs live in `dto/`; `user.schema.ts` defines the user schema, and `users.mappers.ts` maps entities to responses (including dates).
- **Logging**: `nestjs-pino` (`src/core/logger/`) backs the Nest `Logger`; level from `LOG_LEVEL`.

## Frontend architecture (`apps/web`)

- **Rendering**: TanStack Start, server-rendered. The `tanstackStart()` Vite plugin subsumes the router plugin and the configured `nitro()` plugin packages the deployment output. Use the actual build output for deployment; do not assume the Vite intermediate `dist/` layout is the deployable server. There is no `index.html` or `main.tsx`: the document shell is `shellComponent` in `routes/__root.tsx`, and `src/router.tsx` is the composition root.
- **Routing**: file-based routes in `src/routes/`, auto-generated into `routeTree.gen.ts`. `(auth)` is a route group; `_protected` is a layout route whose `beforeLoad` checks the Better Auth session and redirects unauthenticated users — server-side, so it is a real 307. `-components/` folders hold route-local components. Run `pnpm --filter @roadvant/web generate-routes` if the tree gets stale.
- **SSR + a cross-origin API**: the server has no cookie jar, so `lib/incoming-cookie.ts` reads the incoming request's `Cookie` header and interceptors attach it to both the generated SDK and the Better Auth client. See `apps/web/AGENTS.md` §8 — that file is the authority on SSR safety rules.
- **Data fetching (TanStack Query)**: one `QueryClient` per request, a key factory and `queryOptions` factory per feature, one hook per mutation, and route-loader prefetch — the pattern is in [apps/web/AGENTS.md](apps/web/AGENTS.md) §2–§5.
- **API client init**: `setupApiClient()` (`src/lib/api-client.ts`) calls the handwritten `configureApiClient()` wrapper from `@roadvant/api-client` for `VITE_API_URL`, credentials, and `ApiError` normalization, then installs the SSR cookie interceptor. `src/router.tsx` calls it at module initialization; the interceptor reads cookies per request, never at initialization.
- **Auth client**: `src/lib/better-auth/auth-client.ts` (`createAuthClient` with `adminClient` and `organizationClient`, `credentials: "include"`, plus an `onRequest` hook forwarding the cookie during SSR).
- **Dialog state**: see [apps/web/AGENTS.md §9](apps/web/AGENTS.md#9-dialog-lifecycle).
- **UI**: Tailwind CSS v4 (`@tailwindcss/vite`), shadcn-style components in `src/components/ui/`, Base UI, `lucide-react`, `sonner` toasts, and a local `ThemeProvider` (`src/lib/theme/`). Use the `cn()` helper from `src/lib/utils.ts`. Tables use `@tanstack/react-table` (`src/components/table/`).

## Tooling

- **Lint/format**: `ultracite` (an Oxlint/Oxfmt preset) — `pnpm check` / `pnpm fix`. What lint, hooks, commitlint and CI enforce: [conventions — Enforcement](docs/engineering/conventions.md#enforcement).
- **Type checking**: `check-types` uses `tsgo` (`@typescript/native-preview`) in the API, web and packages, and `tsc` in mobile.
- **Shared TS config**: shared packages extend `packages/config/tsconfig.base.json` (strict, `noUncheckedIndexedAccess`, `verbatimModuleSyntax`, ESM/bundler resolution). Apps have their own tsconfigs; check the relevant app config rather than assuming it extends this base.
- **Emails**: `packages/email` builds with `tsdown`; `apps/api` builds it as a `prebuild`/`predev` step. Preview templates with `pnpm --filter @roadvant/email email:dev`.
