import { ApiError, Stops } from "@roadvant/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { deliveriesKeys } from "../deliveries.queries";
import type { DeliveryDetail } from "../deliveries.types";
import { trackingKeys } from "../tracking/tracking.queries";
import { stopMutationKeys } from "./stop-mutation-keys";

export function useRemoveStop(organizationId: string, id: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: stopMutationKeys.remove(organizationId, id),
    // Serialize full-delivery responses, including writes targeting different stops.
    scope: { id: JSON.stringify(stopMutationKeys.all(organizationId, id)) },
    mutationFn: async ({ stopId }: { stopId: string }) => {
      const { data } = await Stops.removeStop({
        path: { id, stopId },
        throwOnError: true,
      });

      return data;
    },
    onSuccess: async (delivery) => {
      const queryKey = deliveriesKeys.detail(organizationId, id);
      await queryClient.cancelQueries({ exact: true, queryKey });

      queryClient.setQueryData<DeliveryDetail>(queryKey, (current) =>
        current &&
        Date.parse(current.updatedAt) > Date.parse(delivery.updatedAt)
          ? current
          : delivery
      );

      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: deliveriesKeys.organizationLists(organizationId),
        }),
        queryClient.invalidateQueries({
          queryKey: deliveriesKeys.activityPages(organizationId, id),
        }),
        // The trip summary shows stop arrivals, departures and punctuality.
        queryClient.invalidateQueries({
          queryKey: trackingKeys.tripSummary(organizationId, id),
        }),
      ]);

      toast.success("Stop removed.");
    },
    onError: async (error) => {
      toast.error(error.message);

      if (error instanceof ApiError && [403, 404, 409].includes(error.status)) {
        await queryClient.invalidateQueries({
          exact: true,
          queryKey: deliveriesKeys.detail(organizationId, id),
        });

        await queryClient.invalidateQueries({
          queryKey: deliveriesKeys.activityPages(organizationId, id),
        });
      }
    },
    retry: false,
  });
}
