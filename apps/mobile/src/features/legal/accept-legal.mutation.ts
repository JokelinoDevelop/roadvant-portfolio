import { Legal } from "@roadvant/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { writeCachedAcceptance } from "./legal-acceptance-cache";
import { legalKeys } from "./legal.keys";

type AcceptedVersions = { termsVersion: string; privacyVersion: string };

/** Accepts the versions the API reported as current; the root guard then opens the app. */
export function useAcceptLegal(userId: string, versions: AcceptedVersions) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async () => {
      const { data } = await Legal.accept({
        body: versions,
        throwOnError: true,
      });

      return data;
    },
    onSuccess: async (acceptance) => {
      queryClient.setQueryData(legalKeys.acceptance(userId), acceptance);
      await writeCachedAcceptance(userId, acceptance.hasAcceptedCurrent);
    },
  });
}
