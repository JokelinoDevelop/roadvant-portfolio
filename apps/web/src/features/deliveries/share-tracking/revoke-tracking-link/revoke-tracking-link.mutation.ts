import { ApiError, TrackingLinks } from "@roadvant/api-client";
import {
  useMutation,
  useMutationState,
  useQueryClient,
} from "@tanstack/react-query";
import { toast } from "sonner";
import { z } from "zod";

import { deliveriesKeys } from "../../deliveries.queries";
import { trackingLinksKeys } from "../tracking-links.queries";

const revokeVariablesSchema = z.object({ linkId: z.uuid() });

function revokeMutationKey(organizationId: string, deliveryId: string) {
  return [
    ...trackingLinksKeys.list(organizationId, deliveryId),
    "revoke",
  ] as const;
}

export function useRevokeTrackingLink(
  organizationId: string,
  deliveryId: string
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: revokeMutationKey(organizationId, deliveryId),
    mutationFn: async (variables: z.infer<typeof revokeVariablesSchema>) => {
      await TrackingLinks.revoke({
        path: { deliveryId, linkId: variables.linkId },
        throwOnError: true,
      });
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: trackingLinksKeys.list(organizationId, deliveryId),
        }),
        queryClient.invalidateQueries({
          queryKey: deliveriesKeys.activityPages(organizationId, deliveryId),
        }),
      ]);

      toast.success("Link turned off.");
    },
    onError: async (error) => {
      toast.error(error.message);

      // A link that is already gone should not linger in the list.
      if (error instanceof ApiError && error.status === 404) {
        await queryClient.invalidateQueries({
          queryKey: trackingLinksKeys.list(organizationId, deliveryId),
        });
      }
    },
    retry: false,
  });
}

/** Ids of the links being revoked right now, so only their rows are disabled. */
export function usePendingRevokedLinkIds(
  organizationId: string,
  deliveryId: string
) {
  return useMutationState({
    filters: {
      mutationKey: revokeMutationKey(organizationId, deliveryId),
      status: "pending",
    },
    select: (mutation) =>
      revokeVariablesSchema.safeParse(mutation.state.variables).data?.linkId,
  });
}
