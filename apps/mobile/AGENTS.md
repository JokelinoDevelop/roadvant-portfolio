# AGENTS.md — `@roadvant/mobile` playbook

Applies under `apps/mobile/`. Inherit root `AGENTS.md` for monorepo architecture and commands, and [docs/engineering/conventions.md](../../docs/engineering/conventions.md) for how code reads (naming, contracts, errors, logging, tests). Read the referenced implementation before extending a pattern; these references explain ownership, not a requirement to copy every detail.

Stack: Expo SDK 57 + Expo Router, React Native, TanStack Query + Form, Better Auth, Zod, Zustand, NativeWind v5. Alias `@/*` → `src/*`.

Read the relevant versioned docs at https://docs.expo.dev/versions/v57.0.0/ before writing code that uses Expo APIs. Check installed versions before applying library examples.

## 1. Feature ownership and routing

References: `src/features/auth/`, `src/features/driver/`, `src/app/(app)/requests/`.

- Keep routes in `src/app/` thin: read and validate parameters, configure navigation, and render feature screens. Keep feature components, hooks, schemas, and operations in `src/features/<feature>/`.
- Colocate cohesive actions as they grow, as in `features/auth/sign-in/`. Avoid global `hooks/`, `types/`, or `mutations/` buckets that scatter one feature across the app.
- Keep navigation and provider composition in `_layout.tsx`. Preserve the root session-loading/error handling and `Stack.Protected` guards; screen guards are navigation controls, while the API remains responsible for authorization.
- Pass identifiers in route parameters and query the current record. Validate external/deep-link parameters before using them; do not pass serialized API objects as navigation state.
- Keep feature internals private to that feature. Promote stable shared concepts into shared components or `lib/` when actual consumers need them; avoid speculative layers and blanket barrel exports.
- Group driver workflows in `list/`, `detail/`, `request-decision/`, and `appointments/`; keep UI shared across them in `components/` and query factories/keys at the feature root. Colocate tests with their subject and keep scenario setup local unless a shared helper clearly improves readability.
- File naming: [conventions — Naming](../../docs/engineering/conventions.md#naming).

## 2. State ownership and forms

References: `src/components/form/form-hooks.tsx`, `src/features/auth/sign-in/`.

- TanStack Query owns server data; Better Auth owns the session; TanStack Form owns form state. Component state owns temporary UI; use Zustand only for client state genuinely shared across screens. Do not mirror API responses or sessions into stores.
- Use effects for external synchronization, with cleanup for subscriptions and timers.
- Use `useAppForm` and existing field wrappers. Keep schemas, defaults, and `formOptions` in `<action>-form.options.ts`; keep submission requests in mutation hooks.
- Reuse shared domain schemas where applicable; keep mobile-specific form validation local.
- Retain input on failed submission, render actionable errors near the form, and prevent duplicate submissions across button and keyboard submit paths.

## 3. API reads and mutations

References: `src/features/driver/driver.queries.ts`, `src/features/driver/driver.keys.ts`, `src/features/auth/sign-in/sign-in.mutation.ts`.

- Call the generated `@roadvant/api-client` SDK for application endpoints and the configured Better Auth client for auth.
- Query factories own keys, request functions, stale times, and retry configuration. Hierarchical keys include the user scope and every input affecting the result, including filters and pagination.
- Pass the query's abort `signal` to the SDK and use `throwOnError: true` so request failures reach Query's error handling. Consume factories from screens/hooks instead of duplicating query definitions.
- One custom hook owns each mutation. Keep affected query keys and cache updates visible in its lifecycle callbacks; avoid generic mutation/cache wrappers that conceal refresh behavior.
- Scope pending state to the affected operation/entity. A write to one list item should not disable unrelated items.

## 4. Session isolation and storage

References: `src/lib/auth-client.ts`, `api-client.ts`, `tanstack-query/session-query-provider.tsx`, `src/app/_layout.tsx`.

- Preserve the session-scoped QueryClient lifetime. Account/session changes must discard the old cache; late requests or mutations must not populate the new session's cache or alter its authentication state.
- Keep authentication transport in the configured clients. Native SDK requests use Better Auth's cookie integration; browser requests use credentials. Do not duplicate cookie/token handling in features.
- Use SecureStore for credentials through the auth integration. Keep ordinary preferences separate from credentials; validate stored values and define defaults and hydration behavior.
- For user-specific persisted data, define its account scope and logout cleanup. Never persist passwords or session secrets in ordinary storage.
- Delivery tracking storage uses Drizzle over expo-sqlite (`features/driver/tracking/storage/`). Schema changes follow [conventions — Database](../../docs/engineering/conventions.md#database). Migrations are bundled as inline SQL (`babel.config.js`, Metro `sql` extension) and applied before the store opens; tests run the same migrations on `node:sqlite`.

## 5. Network failures and retry behavior

References: `src/lib/tanstack-query/query-client.ts`, `query-provider.tsx`, `configure-react-native-query.ts`.

- Reuse the existing app-focus and connectivity integration; clean up listeners and avoid per-screen duplicates. Connectivity status is a hint: requests can still fail while connected.
- Distinguish initial loading, empty results, initial failure, and background refresh. Initial failures offer retry; refresh failures preserve visible data and expose the failure without replacing it with a full-screen loader.
- Keep retry policy in the query configuration ([conventions — Errors](../../docs/engineering/conventions.md#errors-and-failure) bounds it).
- Preserve the current mutation defaults (`retry: 0`, `networkMode: "always"`). Show pending state and report success only after server confirmation.

## 6. Shared UI and platform verification

References: `src/components/ui/`, `src/components/form/`, `src/lib/theme-colors.ts`, `src/app/global.css`.

- Use one shared visual design across iOS and Android: the same colors, typography, icons, spacing, screen layouts, and app-owned controls. Design one common screen set in Figma and verify it on both platforms.
- Reuse existing primitives, theme tokens, and NativeWind conventions. Prefer shared styled React Native components for buttons, cards, tabs, dialogs, sheets, and pickers so their appearance stays consistent across platforms. Use custom shared bottom tabs rather than platform-native tab styling. Keep feature UI within its feature; extract shared components around stable responsibilities rather than superficial visual similarity.
- Account for safe areas once at the appropriate boundary, keyboard visibility, text scaling, accessible labels/roles/states, and usable touch targets. Avoid fixed screen dimensions that break smaller devices or larger text.
- Use virtualized lists for growing collections with stable entity keys. Preserve native navigation behavior, including Android back handling and iOS back gestures, while keeping app-owned navigation visuals consistent. Retain system-managed UI such as keyboards and permission prompts; use platform-specific files only when required by platform behavior or integration, rather than to create separate visual designs.
- Verify changes with `pnpm --filter @roadvant/mobile check-types` (currently `tsc --noEmit`), relevant tests via `pnpm --filter @roadvant/mobile test`, and root `pnpm check` for lint/format. Root guidance's web/API tool assumptions do not replace the mobile scripts.
- Follow the [shared test rule](../../docs/engineering/conventions.md#tests) and the root frontend test layers. Read `vitest.config.mts` and nearby tests first: the current jsdom suite cannot verify native layout, gestures, or navigation integration.
- Inspect affected navigation, keyboard, safe-area, and gesture behavior on a device/emulator. Check both iOS and Android for platform-sensitive changes; report unavailable verification explicitly.

## 7. Readability and hygiene

A developer should be able to find a screen's data source, user actions, state transitions, and failure behavior without tracing through unrelated files.

- Keep files cohesive: screens compose UI, focused hooks coordinate behavior, and query/mutation modules own server interactions. Avoid trivial forwarding hooks and components.
- Give components explicit, minimal props; prefer a descriptive variant or discriminated union when combinations of flags would permit contradictory states.
- Preserve type safety at boundaries: validate untrusted route/storage values and narrow errors. Avoid `any`, non-null assertions, and casts used only to silence the compiler.
- Everything else about how code reads: [docs/engineering/conventions.md](../../docs/engineering/conventions.md).
