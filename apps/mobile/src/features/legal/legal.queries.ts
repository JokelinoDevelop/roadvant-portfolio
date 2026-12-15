import { Legal } from "@roadvant/api-client";
import { queryOptions } from "@tanstack/react-query";

import { writeCachedAcceptance } from "./legal-acceptance-cache";
import { legalKeys } from "./legal.keys";

export const legalQueries = {
  /**
   * Whether the signed-in driver accepted the terms and privacy policy the API
   * publishes now, and which versions those are. Versions change only with a
   * deploy, so an answer holds for the session's cache. Offline it fails
   * instead of waiting, so the root guard can fall back to the cached answer
   * or offer a retry.
   */
  acceptance: (userId: string) =>
    queryOptions({
      queryFn: async ({ signal }) => {
        const { data } = await Legal.get({ signal, throwOnError: true });

        await writeCachedAcceptance(userId, data.hasAcceptedCurrent);

        return data;
      },
      networkMode: "always",
      queryKey: legalKeys.acceptance(userId),
      staleTime: Number.POSITIVE_INFINITY,
    }),
};
