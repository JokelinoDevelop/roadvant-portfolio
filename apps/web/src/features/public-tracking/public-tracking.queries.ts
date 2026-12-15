import { ApiError, PublicTracking } from "@roadvant/api-client";
import { queryOptions } from "@tanstack/react-query";

/** The page refreshes itself; polling is enough, there is no push channel. */
export const PUBLIC_TRACKING_REFRESH_MS = 2 * 60 * 1000;

export const publicTrackingKeys = {
  all: ["public-tracking"] as const,

  detail: (token: string) => [...publicTrackingKeys.all, token] as const,
};

/** A missing, revoked or expired link will not come back by retrying. */
export function isLinkUnavailable(error: Error | null) {
  return error instanceof ApiError && error.status === 404;
}

export const publicTrackingQueries = {
  get: (token: string) =>
    queryOptions({
      queryFn: async ({ signal }) => {
        // `credentials: "omit"`: this page is public, so it must never
        // present (or leak) a signed-in user's session to the API.
        const { data } = await PublicTracking.get({
          credentials: "omit",
          path: { token },
          signal,
          throwOnError: true,
        });

        return data;
      },
      queryKey: publicTrackingKeys.detail(token),
      refetchInterval: PUBLIC_TRACKING_REFRESH_MS,
      retry: (failureCount, error) =>
        failureCount < 2 && !isLinkUnavailable(error),
      staleTime: 60 * 1000, // milliseconds
    }),
};
