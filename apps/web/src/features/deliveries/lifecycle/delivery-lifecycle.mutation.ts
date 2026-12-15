import { ApiError, Deliveries } from "@roadvant/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { customersKeys } from "../../customers/customers.queries";
import { rosterDriversKeys } from "../../roster-drivers/roster-drivers.queries";
import { deliveriesKeys } from "../deliveries.queries";
import type {
  DeliveryAllowedAction,
  DeliveryDetail,
} from "../deliveries.types";

export type DeliveryLifecycleAction = Extract<
  DeliveryAllowedAction,
  "complete" | "cancel"
>;

export function useDeliveryLifecycle(organizationId: string, id: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: [...deliveriesKeys.detail(organizationId, id), "lifecycle"],
    mutationFn: async (action: DeliveryLifecycleAction) => {
      const { data } = await Deliveries[action]({
        path: { id },
        throwOnError: true,
      });

      return data;
    },
    onSuccess: async (delivery, action) => {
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
        // Customer performance counts this delivery.
        queryClient.invalidateQueries({
          queryKey: customersKeys.details(organizationId),
        }),
        // Completing or cancelling frees the load's own driver and counts in their record.
        queryClient.invalidateQueries({
          queryKey: rosterDriversKeys.organization(organizationId),
        }),
      ]);

      toast.success(
        `Delivery ${delivery.loadNumber} ${action === "complete" ? "completed" : "cancelled"}.`
      );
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
