import { Legal } from "@roadvant/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";

import { legalKeys } from "../legal.queries";
import { toInternalPath } from "./to-internal-path";

type AcceptedVersions = { termsVersion: string; privacyVersion: string };

/**
 * Accepts the versions the API reported as current, then continues to where
 * the user was going.
 */
export function useAcceptLegal(versions: AcceptedVersions, redirect?: string) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  return useMutation({
    mutationFn: async () => {
      const { data } = await Legal.accept({
        body: versions,
        throwOnError: true,
      });

      return data;
    },
    onError: (error) => {
      toast.error(error.message);
    },
    onSuccess: async (acceptance) => {
      queryClient.setQueryData(legalKeys.acceptance(), acceptance);
      await navigate({ href: toInternalPath(redirect), replace: true });
    },
  });
}
