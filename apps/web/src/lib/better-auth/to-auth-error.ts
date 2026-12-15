import type { ApiError } from "@roadvant/api-client";
import { toApiError } from "@roadvant/api-client";

/** The error half of every Better Auth client result. */
type BetterAuthError = {
  message?: string | undefined;
  status?: number | undefined;
};

/**
 * Turns a Better Auth error into the same `ApiError` the generated API client
 * throws.
 *
 * Better Auth has its own client and never passes through that client's error
 * interceptor, so without this the two halves of the app would throw different
 * things — and the `defaultError: ApiError` declared in `lib/query-client.ts`
 * would be a lie for every auth mutation.
 *
 * `fallback` covers the responses that carry no message of their own.
 */
export function toAuthError(
  error: BetterAuthError | null | undefined,
  fallback: string
): ApiError {
  return toApiError(
    { message: error?.message || fallback, statusCode: error?.status },
    error?.status
  );
}
