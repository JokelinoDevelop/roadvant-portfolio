import { BrokerDriverRequests } from "@roadvant/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { rosterDriversKeys } from "@/features/roster-drivers/roster-drivers.queries";

import { deliveriesKeys } from "../deliveries.queries";

type AssignNewLoadVariables = { deliveryId: string; rosterDriverId: string };

/**
 * Puts the driver chosen on the new load form onto the load just created.
 * The form says what happened either way, so this toasts nothing itself.
 */
export function useAssignNewLoad(organizationId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      deliveryId,
      rosterDriverId,
    }: AssignNewLoadVariables) => {
      const { data } = await BrokerDriverRequests.sendDriverRequest({
        body: { expiresAt: null, rosterDriverId },
        path: { id: deliveryId },
        throwOnError: true,
      });

      return data;
    },
    onSuccess: async (_data, { deliveryId }) => {
      await Promise.all([
        // The load's page opens next: it must show the driver.
        queryClient.invalidateQueries({
          exact: true,
          queryKey: deliveriesKeys.detail(organizationId, deliveryId),
        }),
        queryClient.invalidateQueries({
          queryKey: deliveriesKeys.organizationLists(organizationId),
        }),
        queryClient.invalidateQueries({
          queryKey: rosterDriversKeys.organization(organizationId),
        }),
      ]);
    },
    retry: false,
  });
}
