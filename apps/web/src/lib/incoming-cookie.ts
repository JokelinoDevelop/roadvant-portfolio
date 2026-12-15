import { createIsomorphicFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";

/**
 * The `Cookie` header of the request currently being served, or `undefined` in
 * the browser.
 *
 * The API is a separate origin, so `credentials: "include"` is what carries the
 * Better Auth session — and that only means anything in a browser. During SSR
 * there is no cookie jar, so every outbound call has to be handed the incoming
 * request's cookie explicitly (see `lib/api-client.ts` and
 * `lib/better-auth/auth-client.ts`).
 *
 * Reading it per call rather than at module load is what keeps it correct under
 * concurrency: `getRequestHeader` resolves against the current request's async
 * context, so one user's cookie can never be captured and reused for another's.
 */
export const getIncomingCookie = createIsomorphicFn().server(() =>
  getRequestHeader("cookie")
);
