import { Stops } from "@roadvant/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { deliveriesKeys } from "../../deliveries.queries";
import type { DeliveryDetail } from "../../deliveries.types";
import { stopMutationKeys } from "../stop-mutation-keys";

/** Dismisses a stop's geofence warnings; the delivery leaves Needs attention for them. */
export function useDismissStopWarnings(
  organizationId: string,
  deliveryId: string
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: [
      ...stopMutationKeys.all(organizationId, deliveryId),
      "dismiss-warnings",
    ],
    scope: {
      id: JSON.stringify(stopMutationKeys.all(organizationId, deliveryId)),
    },
    mutationFn: async (stopId: string) => {
      const { data } = await Stops.dismissStopWarnings({
        path: { id: deliveryId, stopId },
        throwOnError: true,
      });

      return data;
    },
    onSuccess: async (delivery) => {
      queryClient.setQueryData<DeliveryDetail>(
        deliveriesKeys.detail(organizationId, deliveryId),
        delivery
      );

      await queryClient.invalidateQueries({
        queryKey: deliveriesKeys.organizationLists(organizationId),
      });

      toast.success("Warning dismissed.");
    },
    onError: (error) => {
      toast.error(error.message);
    },
    retry: false,
  });
}
