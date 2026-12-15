import { ApiError, DeliveryCheckIns } from "@roadvant/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { deliveriesKeys } from "../deliveries.queries";

export function useRequestCheckIn(organizationId: string, deliveryId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: [
      ...deliveriesKeys.detail(organizationId, deliveryId),
      "check-in",
    ],
    mutationFn: async () => {
      const { data } = await DeliveryCheckIns.request({
        path: { id: deliveryId },
        throwOnError: true,
      });

      return data;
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
      ]);

      toast.success("Check-in sent. The driver replies once stopped.");
    },
    onError: async (error) => {
      toast.error(error.message);

      // Someone else asked, or the load changed: show what is true now.
      if (error instanceof ApiError && error.status === 409) {
        await queryClient.invalidateQueries({
          exact: true,
          queryKey: deliveriesKeys.detail(organizationId, deliveryId),
        });
      }
    },
    retry: false,
  });
}
