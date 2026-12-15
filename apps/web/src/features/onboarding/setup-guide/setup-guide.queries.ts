import { OrganizationSetup } from "@roadvant/api-client";
import { queryOptions } from "@tanstack/react-query";

export const setupGuideKeys = {
  all: ["setup-guide"] as const,
  progress: (organizationId: string) =>
    [...setupGuideKeys.all, organizationId, "progress"] as const,
};

export const setupGuideQueries = {
  progress: (organizationId: string) =>
    queryOptions({
      queryFn: async ({ signal }) => {
        const { data } = await OrganizationSetup.getProgress({
          signal,
          throwOnError: true,
        });

        return data;
      },
      queryKey: setupGuideKeys.progress(organizationId),
      // Mutations that complete a step invalidate it; otherwise it rarely moves.
      staleTime: 5 * 60 * 1000,
    }),
};
