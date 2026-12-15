import { BrokerDriverRequests } from "@roadvant/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { rosterDriversKeys } from "@/features/roster-drivers/roster-drivers.queries";

import { deliveriesKeys } from "../deliveries.queries";

/**
 * Takes the load back from whoever has it or was asked to run it. The load
 * waits for a driver again.
 */
export function useRevokeDriverRequest(
  organizationId: string,
  deliveryId: string
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: [
      ...deliveriesKeys.detail(organizationId, deliveryId),
      "revoke-request",
    ],
    mutationFn: async (requestId: string) => {
      await BrokerDriverRequests.revokeDriverRequest({
        path: { id: deliveryId, requestId },
        throwOnError: true,
      });
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          exact: true,
          queryKey: deliveriesKeys.detail(organizationId, deliveryId),
        }),
        queryClient.invalidateQueries({
          queryKey: deliveriesKeys.organizationLists(organizationId),
        }),
        queryClient.invalidateQueries({
          queryKey: deliveriesKeys.activityPages(organizationId, deliveryId),
        }),
        // The driver is free again.
        queryClient.invalidateQueries({
          queryKey: rosterDriversKeys.organization(organizationId),
        }),
      ]);

      toast.success("The load needs a driver again.");
    },
    onError: (error) => {
      toast.error(error.message);
    },
  });
}
