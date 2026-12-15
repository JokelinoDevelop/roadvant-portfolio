import { ApiError, Deliveries } from "@roadvant/api-client";
import type { UpdateDeliveryDto } from "@roadvant/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { carriersKeys } from "../../carriers/carriers.queries";
import { customersKeys } from "../../customers/customers.queries";
import { rosterDriversKeys } from "../../roster-drivers/roster-drivers.queries";
import { accessorialsKeys } from "../accessorials/accessorials.queries";
import { deliveriesKeys } from "../deliveries.queries";
import type { DeliveryDetail } from "../deliveries.types";

export function useEditDeliveryDetails(organizationId: string, id: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: [...deliveriesKeys.detail(organizationId, id), "edit"],
    mutationFn: async (body: UpdateDeliveryDto) => {
      const { data } = await Deliveries.update({
        body,
        path: { id },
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
        // The carrier's name and detention terms head the carrier's charges.
        queryClient.invalidateQueries({
          queryKey: accessorialsKeys.delivery(organizationId, id),
        }),
        // A carrier change moves the load in carrier performance.
        queryClient.invalidateQueries({
          queryKey: carriersKeys.details(organizationId),
        }),
        // Customer performance counts this delivery.
        queryClient.invalidateQueries({
          queryKey: customersKeys.details(organizationId),
        }),
        // A driver change moves the load between drivers' pages.
        queryClient.invalidateQueries({
          queryKey: rosterDriversKeys.organization(organizationId),
        }),
      ]);

      toast.success("Load saved.");
    },
    onError: async (error) => {
      // A conflict means the delivery moved underneath this editor, so the
      // baseline the form diffs against is stale.
      if (error instanceof ApiError && error.status === 409) {
        await queryClient.invalidateQueries({
          exact: true,
          queryKey: deliveriesKeys.detail(organizationId, id),
        });

        await queryClient.invalidateQueries({
          queryKey: deliveriesKeys.activityPages(organizationId, id),
        });
      }

      toast.error(error.message);
    },
  });
}
