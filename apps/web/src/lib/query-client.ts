import type { ApiError } from "@roadvant/api-client";
import { QueryClient } from "@tanstack/react-query";

import { isRetryableError } from "./missing-record";

// Every error reaching a query or mutation has been normalized by the API
// client's interceptor, so this is the truth rather than a cast: `error` is an
// `ApiError` in every `onError`, `useQuery().error` and error boundary.
declare module "@tanstack/react-query" {
  // Must stay an `interface` — module augmentation works by declaration
  // merging, which a type alias can't do.
  // oxlint-disable-next-line typescript/consistent-type-definitions
  interface Register {
    defaultError: ApiError;
  }
}

/**
 * One retry for network and server failures; a missing record, a malformed
 * id or a refused permission answers the same way again.
 */
export function retryFailedQuery(failureCount: number, error: ApiError) {
  return failureCount < 1 && isRetryableError(error);
}

/**
 * One `QueryClient` per router, which under SSR means one per request.
 *
 * A module-level singleton would be shared by every request the server
 * handles, so one user's cached list could be dehydrated into another user's
 * document. Consumers reach the client through `useQueryClient()` or the
 * router context — never by importing an instance from here.
 */
export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: retryFailedQuery,
        staleTime: 60 * 1000, // sensible global default; override per-query
      },
    },
  });
}
