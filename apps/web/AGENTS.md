# AGENTS.md — `@roadvant/web` playbook

Pattern guide for the web app, auto-loaded when working under `apps/web/`. It states the conventions to follow and points at the reference implementation for each — **the code is the tutorial; read the referenced file rather than trusting a snippet here.** Root `AGENTS.md` covers monorepo concerns and [docs/engineering/conventions.md](../../docs/engineering/conventions.md) covers how code reads; for general library API questions use Context7, not this file.

Stack: React 19 + TanStack Start (SSR, file-based routes) + TanStack Query + TanStack Form, Zod, Tailwind v4 + shadcn/Base UI, Better Auth. Alias `@/*` → `src/*`. All data flows through the generated `@roadvant/api-client` SDK.

**Every route module runs on the server as well as the browser.** Loaders, `beforeLoad` guards and component bodies are all server-executed for the initial document, so `window`, `document`, `localStorage` and bare `location` are only safe inside effects and event handlers (§8).

## 1. Vertical slices

Organize by feature, not by technical layer. Everything a feature needs lives under `src/features/<feature>/`. Reference: `features/auth/`, `features/users/`.

- Colocate by feature. No global `hooks/` / `mutations/` / `types/` buckets scattering a feature.
- Promote to a shared location only on the **second** use, not in anticipation (YAGNI).
- Slices never import from another slice's internals — shared needs go to `shared/` or a shared component dir (§6).
- Routes stay thin (§5): logic lives in the slice, not the route file.

**Slice layout** (add files as the feature grows): `<feature>.queries.ts` (§2), `<action>.mutation.ts` (§3), `<feature>-page.tsx`, `<action>-form.tsx` + `<action>-form.options.ts` (§4), `shared/`.

**Sub-slice folders keep the root scannable.** Reference: `features/users/`. Every entry at a feature's root is either a **feature-wide entry** (`<feature>-page.tsx`, `<feature>.queries.ts`, `<feature>.types.ts`) or a **named sub-slice folder** — never a loose action/table/detail file. Group by cohesive area:

- **Action slices** — one folder per user action, bundling everything it needs: `create-user/`, `edit-user/`, `delete-users/` each hold their `-dialog.tsx` + `-form.tsx` + `-form.options.ts` + `.mutation.ts`. Apply this even to a one-file action (`request-reset-password/`) so the pattern stays uniform. Name files `<action>-*` and the folder for the action.
- **Cohesive UI areas** — when a cluster of files exists only to serve one surface, fold them into a folder named for that surface: `table/` holds `users-table.tsx`, `use-users-controls.ts`, `users-columns.tsx`, `users-row-actions.tsx`, and its toolbar popovers; `user-detail/` holds the user page and its cards. Prefix files with the feature (`users-*`), not the singular (`user-*`).

Cross-slice code (schemas, enums, sort/filter defs) goes in `shared/` (§4), reachable via `../shared/…`; a sub-slice may import a sibling slice's public component (e.g. `table/` opens `../edit-user/edit-user-dialog`) but never its internals.

**File naming**: [conventions — Naming](../../docs/engineering/conventions.md#naming).

## 2. TanStack Query — reads

Reference: `features/users/users.queries.ts`. Each `<feature>.queries.ts` exports a key factory and a query-options factory.

- **`QueryClient` is per-request, never a module singleton.** `createQueryClient()` (`src/lib/query-client.ts`) is called once per router in `src/router.tsx`, which under SSR means once per request — a shared instance would dehydrate one user's cache into another user's document. `setupRouterSsrQueryIntegration` handles dehydration/hydration and mounts `QueryClientProvider`. Reach the client through `useQueryClient()` or the router context (typed via `createRootRouteWithContext` in `routes/__root.tsx`); never export or import an instance.
- **Key factory is hierarchical** — every level spreads its parent (`list` extends `lists` extends `all`) so you can invalidate at any granularity.
- **`queryOptions` factories own all config** (`staleTime`, `placeholderData`, …). The `queryFn` calls the generated SDK with `throwOnError: true` and returns `data`. Components never inline `queryFn`/`queryKey` or re-specify options.
- Components consume the factory directly: `useQuery(usersQueries.list(params))`. Prefetch in the route loader (§5).

## 3. TanStack Query — mutations

One `useXxx` hook per file (`<action>.mutation.ts`). Reference: `features/auth/sign-in/sign-in.mutation.ts`.

- The hook owns its cache side-effects in `onSuccess`, using `const queryClient = useQueryClient()` against the key factory: `invalidateQueries` (default), `setQueryData` (response _is_ the new state), `removeQueries` (delete/logout). Optimistic updates only for high-frequency, latency-sensitive actions — not the default.
- Keep cache updates and invalidation inline in each mutation hook's lifecycle callbacks (`onSuccess`, `onError`, or `onSettled`, as appropriate), using the relevant query-key factories. Do not extract these operations into shared cache helpers or generic mutation wrappers solely to remove repetition. Prefer a little duplication so each mutation's affected queries and refresh timing remain explicit and independently controllable.
- Errors surface in `onError` ([conventions — Errors](../../docs/engineering/conventions.md#errors-and-failure)); success toasts and navigates.
- **Scope pending state to the entity, not the query.** One `useIsMutating({ mutationKey })` freezes every row of a list while any single row writes. Use `useMutationState` with a `status: "pending"` filter and a `select` over `state.variables` to derive the affected ids, then disable only those rows. Parse those variables at that boundary with a small Zod schema rather than narrowing on `typeof`, and keep the variables shape uniform across mutations sharing a key — `useCreateStop` legitimately carries no `stopId`, because a stop that does not exist yet has no id. Reference: `features/deliveries/stops/use-pending-stop-ids.ts`.

## 4. Forms + Zod (TanStack Form)

Use the **`useAppForm` factory** (`src/components/form/hooks.tsx`), not raw `useForm`; add reusable field types there. Reference: `features/auth/sign-in/`.

- Zod schema, `defaultValues`, and `formOptions(...)` live in `<action>-form.options.ts`; validation via `revalidateLogic` with the schema on `validators.onDynamic`.
- The form component spreads the options into `useAppForm`, wires `onSubmit` to the mutation's `mutateAsync`, and renders fields with `form.AppField` + pre-bound field components. Keep it presentational.
- Reusable schemas go in `shared/` (e.g. `features/auth/shared/password-schema.ts`). Field errors render through `components/form/field-errors.tsx`.

## 5. Routing & URL-as-state

Reference: `routes/_protected/users/index.tsx`.

- File-based routes in `src/routes/` compile to the generated `routeTree.gen.ts` (`pnpm --filter @roadvant/web generate-routes` if stale). `(auth)` = group; `_protected` = auth-guarded layout; `-components/` = route-local components.
- **There is no `index.html` and no `main.tsx`.** The document shell — `<html>`/`<head>`/`<body>`, `HeadContent`, `Scripts`, and the app-wide providers — is `shellComponent` in `routes/__root.tsx`; title and meta go in that route's `head()`. `src/router.tsx` is the composition root (API client, `QueryClient`, SSR query integration).
- Auth guards run **on the server** for the initial request, so `redirect()` from a `beforeLoad` is a real 307 rather than a post-hydration flash. Take `location` from the `beforeLoad` argument — the global `location` does not exist server-side.
- URL is the source of truth for server state (pagination/filters/search). Validate search params with Zod in `validateSearch`; use `stripSearchParams` to keep defaults out of the URL.
- Loaders prefetch through the query factories (`context.queryClient.query(...)` with `loaderDeps`) so components render warm. Await or return data required for rendering; handle intentionally deferred prefetch failures. A query first started during SSR instead of in the loader can hydrate as a fetch that never settles. `query()` respects `staleTime`; the deprecated `ensureQueryData` behavior is preserved by `query({ ...options, staleTime: 'static' })` only when deliberately choosing cache-first data regardless of age.
- Routes stay thin: validate search → prefetch → render `<FeaturePage />`. No business logic.

## 6. Shared component taxonomy

Reach for the right bucket; don't dump everything in `ui/`.

| Location              | Holds                                      |
| --------------------- | ------------------------------------------ |
| `components/ui/`      | shadcn/Base UI primitives (vendored)       |
| `components/form/`    | form-field wrappers + `useAppForm` factory |
| `components/global/`  | app-wide boundaries (error / not-found)    |
| `components/app/`     | cross-feature app components               |
| `routes/-components/` | route-local layout (not reusable)          |
| `features/<f>/`       | everything specific to one feature         |

Add shadcn components with `pnpm dlx shadcn@latest add <name>`.

## 7. Guardrails

- No business logic in route files or presentational components — side-effects live in mutation hooks.
- Type-check with `pnpm --filter @roadvant/web check-types` before calling a change done.
- Contracts, naming, props types and lint rules: [docs/engineering/conventions.md](../../docs/engineering/conventions.md).

## 8. SSR safety

The API is a **separate origin**, so nothing about authentication is automatic on the server. References: `lib/incoming-cookie.ts`, `lib/api-client.ts`.

- **Cookies are forwarded explicitly.** `credentials: "include"` only means something in a browser; during SSR there is no cookie jar. `getIncomingCookie()` reads the current request's `Cookie` header through `createIsomorphicFn`, and two interceptors attach it — one on the generated SDK (`lib/api-client.ts`), one on the Better Auth client (`lib/better-auth/auth-client.ts`). Read it **per call**, never captured at module load: that is what keeps concurrent requests from borrowing each other's session.
- **The cookie interceptor lives in `apps/web`, not in `@roadvant/api-client`.** That package is also consumed by `apps/mobile`; a `@tanstack/react-start` import inside it would break the Expo build.
- **No browser globals at module scope or in route lifecycle code.** `window`, `document`, `localStorage` and bare `location` are fine in effects, event handlers and mutation `onSuccess` (those only run client-side) — never in a loader, `beforeLoad`, or a component's render path.

- Per-user state never lives in a module singleton ([conventions — Security](../../docs/engineering/conventions.md#security-and-tenancy)); the `QueryClient` rule in §2 is the main case.

## 9. Dialog lifecycle

- Pass the subject of a dialog as a **non-optional prop** from the parent that already holds it, so the dialog has one piece of state and nothing to keep in sync — `members-row-actions.tsx` passes `member={member}` beside `open={activeDialog === "role"}`. A modal dialog already prevents two opening at once, so per-row editors need no extra coordination.
- Let Base UI manage dialog and sheet mounting through `open`. Do not conditionally remove content with `open && ...` or `open ? ... : null`; the content must remain mounted during the exit animation.
- Do not change a form's `key` based on `open` or reset form values when closing. Keep form state inside the content so it resets after unmounting, or reset on the next open if the form state lives outside the content. Reopening creation starts a fresh draft; reopening an editor uses the current saved values.
- Keep any payload needed to render closing content until `onOpenChangeComplete` reports the close has finished; clearing it in `onOpenChange` makes the content vanish mid-slide. Use `useDialogState<T>()` (`components/app/use-dialog-state.ts`) only when a payload must outlive the close transition: it keeps `open` and `payload` in step and clears the payload when the transition completes. It prevents two invalid states — _open with no payload_ (needs a `hasEditor` guard) and _closed while still holding one_, which greys out a whole list after its dialog has visually closed.

## 10. Motion

Motion is CSS only (no animation library) and lives in tokens, so a new surface picks a token rather than inventing timings. Reference: the "Motion" block in `src/styles.css`.

- **What moves.** Things that arrive, leave, or change place: a page, a dialog, a tab's rule, a segmented control's thumb, content replacing a skeleton, an error appearing, a count changing. Hover and focus change colour only. Table rows, list refreshes and anything on a timer never animate: a dispatcher watches these all day.
- **Tokens.** `ease-emphasized` for anything that arrives or travels, `ease-spring` for small marks only (a thumb, a check, a count). `animate-rise-in` for content that arrives after the page, `animate-fade-in` for content replacing a skeleton in place, `animate-pop` for a mark or count that just changed, `animate-grow-x` for a rule or bar that draws. Tune one use with `animation-duration-*` and `delay-*`, never arbitrary values.
- **Budget.** 150ms for colour, 200–250ms for travel, up to 360ms for an entrance; exits are faster than entrances (dialogs leave in 100ms). Only the signed-out pages go slower.
- **Nothing animates for content the page arrived with.** Server-rendered content is simply there. Animate what replaces a placeholder (`KpiTile` remembers that it mounted loading) or what the user just asked for (an unfolded stop), and count changes only after the first known value (`hooks/use-change-count.ts`).
- **Page changes** are a view transition of type `page`, started by the router only when the path changes (`src/router.tsx`); a tab, filter or pagination change updates in place. Only the app shell's page area animates; `TopBar` is its own group so it stays put. A new full-page layout outside `AppShell` gets no transition unless it names its own area.
- **Shared mechanisms, not one-offs.** `TabsList` (`line`, `page`) draws one sliding rule, segmented `ToggleGroup`s one sliding thumb, and a chevron inside anything with `aria-expanded` turns over by itself: do not add a per-item underline, a pressed background or `rotate-180`.
- **Reduced motion** is handled once, globally: every animation and transition lands at once and page changes do not animate. Prefix decorative animations with `motion-safe:` anyway, and never make a state readable only through motion.

## Patterns to expand later

Document here as we formalize them (each grounded in a real reference): optimistic-update recipe, error/empty/loading state components, feature-level access control, testing (Vitest + Testing Library).
