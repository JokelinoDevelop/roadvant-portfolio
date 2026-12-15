import { ApiError, Users } from "@roadvant/api-client";
import { queryOptions } from "@tanstack/react-query";

export const accountKeys = {
  all: (userId: string) => ["account", userId] as const,
  organizations: (userId: string) =>
    [...accountKeys.all(userId), "organizations"] as const,
};

export const accountQueries = {
  /** Organizations the user is a member of; drivers invited by email may have none. */
  organizations: (userId: string) =>
    queryOptions({
      queryKey: accountKeys.organizations(userId),
      staleTime: 5 * 60_000,
      retry: (failureCount: number, error: Error) =>
        !(error instanceof ApiError && [401, 403].includes(error.status)) &&
        failureCount < 2,
      queryFn: async ({ signal }) => {
        const { data } = await Users.getLoggedInUserOrganizations({
          signal,
          throwOnError: true,
        });

        return data;
      },
    }),
};
