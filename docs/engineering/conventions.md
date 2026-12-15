# Code conventions

How Roadvant code reads. The `AGENTS.md` files own architecture, commands and app playbooks; this page owns how code reads.

**Agreed 11 November 2026.**

## Principles

1. **Readable first.** Code is read far more often than written. Prefer the obvious version over the clever or short one.
2. **One way to do a thing.** Reuse the existing pattern; a new one is added only when the old one cannot fit, and then it replaces the old one.
3. **YAGNI.** Implement current requirements. No speculative options, extension points or abstractions for hypothetical consumers. Extract shared code when it names a stable concept and makes callers simpler; repetition alone is not a reason.
4. **Minimal, derived state.** Derive values when practical. Do not store the same information twice or use effects to synchronize redundant UI state.
5. **Tools enforce what they can.** Anything a linter, formatter, type checker or test can catch is enforced there ([Enforcement](#enforcement)), not in review. Check the installed library's capabilities before building custom bookkeeping.

## Domain language

Names match [docs/FEATURES.md](../FEATURES.md) and the module READMEs (for example [apps/api/src/deliveries/README.md](../../apps/api/src/deliveries/README.md)): **organization**, **customer**, **delivery** (not load or shipment in code), **stop**, **driver**, **driver request**, **accessorial** with its kinds **detention** and **lumper**, **carrier reference**, **proof of delivery**, **tracking session**. Shared vocabularies live once in `@roadvant/shared` (`ACCESSORIAL_KINDS`, `ACCESSORIAL_STATUSES`). A new concept gets its name in FEATURES.md's glossary before it spreads through code.

## Naming

- **Files**: kebab-case; one primary export per file, named after it. The suffix names the role:

  | Area | Suffixes |
  | --- | --- |
  | API | `*.module.ts`, `*.controller.ts`, `*.service.ts`, `*.repository.ts`, `*.schema.ts`, `*.adapter.ts`, `*.exceptions.ts`, `policies/*.policy.ts`, `dto/<action>.dto.ts`, `*.queue.ts`, `*.processor.ts`, `*.reconciler.ts`, `*.outbox-handler.ts` |
  | Web | `<feature>.queries.ts`, `<action>.mutation.ts`, `<feature>-page.tsx`, `<action>-form.tsx`, `<action>-form.options.ts`, `use-*.ts` |
  | Mobile | `<feature>.queries.ts`, `<feature>.keys.ts`, `<action>.mutation.ts`, `-screen.tsx`, `<action>-form.options.ts`, `use-*.ts` |
  | Tests | `*.test.ts(x)` (unit), `*.integration-test.ts`, `*.e2e-test.ts` |

- **Components** that accept props declare a named `<ComponentName>Props` type immediately above the component and use it in the signature.
- **Business meaning over implementation.** Functions name the action and its subject (`assertAssignableToDelivery`, `findOwnerMembershipByOrgId`); variables name the entity or result (`deliveryId`, `ownedAssignment`, `permissionCheck`, `closedSession`). Do not add redundant words to already clear local names.
- **Banned vague names** where several meanings are possible: `data`, `result`, `current`, `handle`.
- **Snapshots and units are in the name**: `receivedAt`, `assignmentBeforeLock`, `timeoutMs`, `freeMinutes`, `amountCents`. Instants end in `At`.

## Size and shape

- Treat roughly 300 lines as a signal to split a file along a responsibility, not an automatic limit.
- A broad function reads as a short sequence of business steps. Extract deeply nested or independently meaningful work into focused, named helpers, keeping transaction boundaries, side effects and business decisions visible where they are owned.
- Early returns over nested `if`/`else`; no nested ternaries; no boolean parameters that switch materially different behavior (write two functions, or a discriminated union for props).
- **Callbacks are deliberate.** Short callbacks suit deferred or scoped execution (work that must wait for a lock, or be skipped on a command replay). Move multi-step business logic out of nested callbacks into named methods, and document when the callback runs if timing is part of correctness. Do not replace deferred callbacks with already-started promises or a generic workflow abstraction.
- **JSDoc** above non-obvious public operations and broad orchestration helpers: what it accomplishes, who uses it when relevant, and requirements or effects (transaction or lock ownership, retries, idempotency, external effects). Inline comments explain non-obvious reasoning. Do not narrate the code, repeat the signature or document trivial methods; update comments with the code.
- No dead code, commented-out alternatives or debug output. Remove code, imports, types and comments a change makes obsolete; keep unrelated cleanup in a separate change. Respect existing `// oxlint-disable-*` pragmas, and give any new one a `-- reason`.

## Contracts

- **Zod is the single source of truth** for every validated shape: API DTOs (`createZodDto`), forms, route search params, stored values. Infer types from the schema (`z.infer`, `z.input`); never hand-write a parallel `interface`.
- **Request, response and persistence contracts are separate.** Define each as a readable `z.object(...)` or `z.strictObject(...)`. Prefer small duplication over `.pick()`, `.omit()`, `.extend()` or spreads that couple independently evolving contracts. Share stable field validators (UUIDs, `isoDateTimeSchema`, `ianaTimeZoneSchema`); reuse a whole schema only when it intentionally is the same contract.
- **API transport types come only from `@roadvant/api-client`.** Web and mobile never redeclare API shapes or hand-write `fetch` calls to the API.
- Run `pnpm generate:api-client` after changing any API route, DTO or schema, and commit the regenerated client with the change.
- Never edit generated files: `packages/api-client/src/generated/`, `packages/api-client/openapi.json`, `apps/web/src/routeTree.gen.ts`, `apps/api/drizzle/` migrations once applied, and `apps/mobile/src/features/driver/tracking/storage/drizzle/`.

## Dates and time

- **Storage.** Instants are `timestamp with time zone` columns (`timestamp("…_at", { withTimezone: true })`), read by Drizzle as `Date`. The exception is the Better Auth tables in `auth.table.ts`, generated by `pnpm auth:generate` with plain `timestamp` columns. The mobile tracking database stores instants as epoch milliseconds (`integer`).
- **Wall-clock context is stored as an IANA zone beside the data**, validated with `ianaTimeZoneSchema`: each stop's `time_zone` (appointments, arrivals and departures are shown and edited in the stop's zone) and the organization's `time_zone` (day boundaries for analytics and "today" counts, computed in the API).
- **API serialization.** Responses expose instants as ISO-8601 UTC strings through `isoDateTimeSchema` (`apps/api/src/common/schemas/date.schema.ts`), applied by the global serializer; requests send ISO-8601 strings validated with `z.iso.datetime()`.
- **Local time exists only at the display and input edge, always with an explicit zone.** Web and mobile display with `Intl.DateTimeFormat` and an explicit `timeZone` (the stop's, the organization's, or `"UTC"` labelled as UTC). Web converts wall-clock input to instants with `@js-temporal/polyfill`, rejecting DST gaps and folds (`features/deliveries/stops/stop-time.ts`); `date-fns` with `@date-fns/tz` (`TZDate`) formats zoned values.
- Never format an instant in the runtime's default zone in server-rendered code: the server's zone is not the browser's, so the document and hydration disagree.

## Errors and failure

- **No swallowed errors.** A `catch` handles the error completely, adds context and rethrows, or converts it to a domain error. A failure deliberately survived (a best-effort cleanup, a background sync) is logged ([Logging](#logging)) with the reason in a comment.
- **API**: expected failures are named exceptions from the feature's `*.exceptions.ts`, formatted by the global filter; what a missing row means is decided in the service ([API playbook §5](../../apps/api/AGENTS.md#5-services--repositories--business-logic-and-data-access)). Every `:id` route parameter uses `ParseUUIDPipe`, so a malformed id is a 400, not a driver error.
- **Clients**: every SDK error is normalized to `ApiError` (`packages/api-client/src/api-error.ts`) by `configureApiClient`; Better Auth's `{ data, error }` results are unwrapped into thrown errors inside the mutation. Mutation hooks surface failures in `onError`, once per failure: `toast` from `sonner` on web; an inline error or the existing toast on mobile.
- **Retries**: automatic read retries are bounded and live in the query client configuration: web retries a failed query once; mobile retries twice and never retries validation, authentication, authorization or missing-record failures (400, 401, 403, 404, 422). Mutations are not retried automatically unless repeating them is explicitly safe.
- **A timeout does not prove a write failed.** Where repeating could duplicate work, reconcile server state before offering another submission, and use server-supported idempotency when it exists: routes with an optional `Idempotency-Key` header in the generated client replay the first response to a repeated key. Generate the key once per user action (when the form is submitted, not per request) and reuse it on every retry of that action.

## Security and tenancy

- **Authorize explicitly.** Routes are protected by default (`@AllowAnonymous()` opts out). The global guard only proves a session exists: global (admin) surfaces carry `@RequireGlobalPermissions(...)` and organization surfaces `@RequireOrganizationPermissions(...)` (`apps/api/src/auth/permissions.decorator.ts`, organization permissions in `@roadvant/shared`); business rules about a record live in `policies/*.policy.ts`. Client-side guards are navigation, never authorization.
- **No database entities in responses.** A response schema is an explicit allow-list of fields, enforced at runtime by `@ZodResponse` and at compile time by the handler's `*Input` return type; a new column never publishes itself.
- **Organization scope in every query.** The organization comes from the session (`requireActiveOrganizationId`), never from the request body, and every repository query on organization data filters by it. A record from another organization is indistinguishable from a missing one.
- **Customer scope on every member-facing customer or delivery read.** A member set to Team customers sees only their teams' customers and what hangs off them ([teams README](../../apps/api/src/teams/README.md)). A route that names a delivery or customer carries `@RequireDeliveryInScope` or `@RequireCustomerInScope`, which answer 404 outside the scope; a list or aggregate takes `@ActiveCustomerScope()` and filters with `customerInScope`. Driver, public-link and background paths are not member reads and stay unscoped. `customer-scope.coverage.test.ts` fails when a delivery or customer route has neither.
- **No per-user state in module singletons.** A module is evaluated once per process: the web `QueryClient` is created per request and the mobile one per session. See [web SSR safety](../../apps/web/AGENTS.md#8-ssr-safety) and [mobile session isolation](../../apps/mobile/AGENTS.md#4-session-isolation-and-storage).

## Database

- Change a schema in `apps/api/src/core/database/schemas/`, then `pnpm db:generate` to create a migration and commit it; `pnpm db:migrate` applies migrations. `pnpm db:push` is for throwaway local and test databases only.
- Never edit a migration that has been applied anywhere; add a new one. `pnpm db:check` verifies migration consistency.
- The mobile tracking database has its own schema and migrations: change `tracking-db-schema.ts`, then run `pnpm --filter @roadvant/mobile db:generate`.

## Logging

- **API**: the Nest `Logger` (`new Logger(ClassName.name)` from `@nestjs/common`), routed through pino by `nestjs-pino`; level from `LOG_LEVEL`.
- **Mobile**: `logger` from `apps/mobile/src/lib/logger.ts`.
- **No `console` in product code.** Command-line scripts (the seed, OpenAPI generation, the client watcher) and build configs may print to the terminal.
- **No personal data or secrets in logs**: no passwords, tokens, session ids, cookies, OTPs or request payloads with personal data. Log record ids instead; URLs carrying tokens are redacted (`apps/api/src/core/logger/redact-url.ts`).

## Tests

Every test must protect a credible production behavior: before adding one, answer **"What production bug would this test catch?"** in one sentence. If there is no convincing answer, do not add it. Assert observable outcomes (returned data, persisted state, HTTP status and payload, emitted work, deliberate errors, API requests, navigation, cache changes, permission and validation boundaries, error handling), mock only boundaries outside the unit under test (HTTP, authentication, third parties), and do not optimize for a coverage percentage. Layer choice and per-app detail: [backend](../../AGENTS.md#backend-test-layers), [frontend](../../AGENTS.md#frontend-test-layers), [API suites](../../apps/api/AGENTS.md#9-testing).

## Git

- Branch from `develop`; pull requests target `develop`. `main` receives only release merges. Pull requests are merged with merge commits, so every branch commit lands on `develop`.
- Commit messages and pull request titles follow [Conventional Commits](https://www.conventionalcommits.org/): `type(scope): subject`, scope optional, subject in the imperative and lower case (`fix(web): Keep …` fails). Body and footer lines stay within 100 characters.
  - Types: `feat`, `fix`, `docs`, `chore`, `refactor`, `test`, `perf`, `build`, `ci`, `style`, `revert`.
  - Scopes: `api`, `web`, `mobile`, `api-client`, `email`, `shared`, `config`, `deps`. Name the feature in the subject (`fix(web): keep accessorial totals current`).
- Enforced by commitlint ([commitlint.config.ts](../../commitlint.config.ts)): the lefthook `commit-msg` hook checks each local commit, and the [Commitlint workflow](../../.github/workflows/commitlint.yml) checks every commit in a pull request and its title. Merge commits are ignored.

## Common mistakes

| Area | Do not | Do instead |
| --- | --- | --- |
| All | Read `process.env` in product code | Import the validated env module: `@/env` (API), `@/lib/env` (mobile), `packages/email/src/env.ts`; web reads `import.meta.env` |
| All | Edit generated files, or deep-import `@roadvant/api-client` internals | Regenerate (`pnpm generate:api-client`, `generate-routes`, `db:generate`); import from `@roadvant/api-client` |
| All | Hand-write API response types or derive one contract from another with `.pick()`/`.extend()` | Generated SDK types; explicit, separate schemas ([Contracts](#contracts)) |
| All | Format an instant without an explicit time zone | `Intl.DateTimeFormat` with the stop's, organization's or labelled UTC zone ([Dates and time](#dates-and-time)) |
| All | `console.log` or log tokens, cookies or personal data | Nest `Logger` or mobile `logger`; log record ids |
| API | Pass a transaction handle through method signatures | `@Transactional()` on the service, or `withLockedDelivery` ([API playbook §5](../../apps/api/AGENTS.md#transactions)) |
| API | Return a selected row or table-derived schema as the response | An explicit response allow-list with `@ZodResponse` |
| API | Trust an `organizationId` from the request, or query organization data without it | `requireActiveOrganizationId(session)`, filter every query by it |
| API | Add a delivery or customer route, list or count without the customer scope | A scope decorator on the route; `customerInScope` in the list query ([Security](#security-and-tenancy)) |
| Web | Inline `queryKey`/`queryFn` or re-specify query options in a component | The feature's `<feature>Queries` factory ([web playbook §2](../../apps/web/AGENTS.md#2-tanstack-query--reads)) |
| Web | Start a query first during render that the route loader should prefetch | Prefetch in the route `loader` through the factory; a query first started during SSR can hydrate as a fetch that never settles |
| Web | Freeze a whole list with `useIsMutating` while one row writes | Derive pending ids with `useMutationState` ([web playbook §3](../../apps/web/AGENTS.md#3-tanstack-query--mutations)) |
| Web | Clear a dialog's payload in `onOpenChange` | Keep it until the exit transition completes; `useDialogState` ([web playbook §9](../../apps/web/AGENTS.md#9-dialog-lifecycle)) |
| Web | Touch `window`, `document`, `localStorage` or bare `location` in loaders, `beforeLoad` or render | Effects and event handlers only ([web playbook §8](../../apps/web/AGENTS.md#8-ssr-safety)) |
| Web | Capture the request cookie or create a `QueryClient` at module load | Read the cookie per call; one client per request ([web playbook §8](../../apps/web/AGENTS.md#8-ssr-safety)) |
| Mobile | Let a previous session's late request write into the new session's cache | Session-scoped QueryClient ([mobile playbook §4](../../apps/mobile/AGENTS.md#4-session-isolation-and-storage)) |
| Clients | Retry a non-idempotent mutation, or treat a timeout as a failed write | `retry: 0` for mutations; reconcile server state first ([Errors and failure](#errors-and-failure)) |

## Enforcement

| Mechanism | Checks |
| --- | --- |
| oxfmt (Ultracite preset) | Formatting of code and JSON ([oxfmt.config.ts](../../oxfmt.config.ts)) |
| oxlint (Ultracite) | Ultracite's core, Vitest, React, TanStack and anti-slop presets plus the shadcn, TanStack Router and `@stylistic` plugins ([oxlint.config.ts](../../oxlint.config.ts)). Repository rules: `no-console` and `node/no-process-env` everywhere except the overrides listed in the config, [import boundaries](../../tooling/oxlint/import-boundaries.ts) for generated SDK internals and API repositories, `type` over `interface`, function declarations, blank-line padding. Generated files and `apps/web/src/components/**` are not linted |
| tsgo / tsc | Strict type checking through `pnpm check-types` in every package with that script: `tsgo` for the API, web, `api-client` and `email`, `tsc` for mobile. `@roadvant/shared` is checked through its consumers |
| lefthook | `pre-commit`: `ultracite fix` on staged files, re-staged. `commit-msg`: commitlint |
| commitlint | Commit message and pull request title format ([Git](#git)) |
| CI | [Commitlint](../../.github/workflows/commitlint.yml) checks PRs. [Quality](../../.github/workflows/quality.yml) checks high and critical dependency advisories, lint, types, unit tests, builds, OpenAPI, SDK and route drift, Expo bundles and API integration and end-to-end tests on PRs and pushes to `develop` and `main` |
| Tests | Vitest suites: API unit, integration and e2e; web, mobile and email unit |
| Review | Everything else on this page: naming, domain language, contract separation, tenancy and authorization, error handling, logging content, date handling, test value, and every common mistake not caught above |
