import { DeliveryAttention } from "@roadvant/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { deliveriesKeys } from "../deliveries.queries";

type SnoozeVariables = {
  deliveryId: string;
  /** When the load counts in Needs attention again; null ends the snooze now. */
  until: string | null;
};

/**
 * Sets a load aside in Needs attention for a while, or brings it back. One
 * hook for the whole board: the load is a variable, so a row needs no
 * mutation of its own.
 */
export function useSnoozeAttention(organizationId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: [
      ...deliveriesKeys.organizationLists(organizationId),
      "snooze",
    ],
    mutationFn: async ({ deliveryId, until }: SnoozeVariables) => {
      const { data } =
        until === null
          ? await DeliveryAttention.endSnooze({
              path: { id: deliveryId },
              throwOnError: true,
            })
          : await DeliveryAttention.snooze({
              body: { until },
              path: { id: deliveryId },
              throwOnError: true,
            });

      return data;
    },
    onSuccess: async ({ attentionSnoozedUntil }) => {
      await queryClient.invalidateQueries({
        queryKey: deliveriesKeys.organizationLists(organizationId),
      });

      toast.success(
        attentionSnoozedUntil === null
          ? "Back in Needs attention."
          : "Snoozed. It comes back by itself."
      );
    },
    onError: (error) => {
      toast.error(error.message);
    },
    retry: false,
  });
}
