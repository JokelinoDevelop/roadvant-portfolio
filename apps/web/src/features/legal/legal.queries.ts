import { Legal } from "@roadvant/api-client";
import { queryOptions } from "@tanstack/react-query";

export const legalKeys = {
  all: ["legal"] as const,
  acceptance: () => [...legalKeys.all, "acceptance"] as const,
};

export const legalQueries = {
  /**
   * Whether the signed-in user accepted the current terms and privacy policy.
   * Versions change only with a deploy, which reloads the page, so an answer
   * stays good for the life of the cache.
   */
  acceptance: () =>
    queryOptions({
      queryFn: async () => {
        const { data } = await Legal.get({ throwOnError: true });

        return data;
      },
      queryKey: legalKeys.acceptance(),
      staleTime: Number.POSITIVE_INFINITY,
    }),
};
