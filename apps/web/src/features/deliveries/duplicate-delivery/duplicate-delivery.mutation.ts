import { Deliveries } from "@roadvant/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";

import { setupGuideKeys } from "@/features/onboarding/setup-guide/setup-guide.queries";
import { useIdempotencyKey } from "@/lib/use-idempotency-key";

import { deliveriesKeys } from "../deliveries.queries";
import type { DeliveryDetail } from "../deliveries.types";
import { loadNumberConflictMessage } from "../shared/load-number-conflict";
import type { DuplicateDeliveryValues } from "./duplicate-delivery-form.options";

/**
 * Copies a delivery into a new load, then opens the copy's page with the
 * first stop's editor, because a copy has places but no dates yet.
 */
export function useDuplicateDelivery(
  organizationId: string,
  sourceDeliveryId: string
) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const idempotency = useIdempotencyKey();

  return useMutation({
    mutationFn: async (values: DuplicateDeliveryValues) => {
      const { data } = await Deliveries.duplicate({
        body: values,
        path: { id: sourceDeliveryId },
        headers: idempotency.headersFor(values),
        throwOnError: true,
      });

      // Only this submission is done; others in flight keep their keys.
      idempotency.forget(values);

      return data;
    },
    onError: (error) => {
      // The form shows a taken load number on its field instead.
      if (!loadNumberConflictMessage(error)) {
        toast.error(error.message);
      }
    },
    onSuccess: async (copy) => {
      queryClient.setQueryData<DeliveryDetail>(
        deliveriesKeys.detail(organizationId, copy.id),
        copy
      );

      await queryClient.invalidateQueries({
        queryKey: deliveriesKeys.organizationLists(organizationId),
      });

      // The setup guide links to the newest delivery, which is now the copy.
      void queryClient.invalidateQueries({
        queryKey: setupGuideKeys.progress(organizationId),
      });

      toast.success(`Load ${copy.loadNumber} created. Choose its days.`);

      await navigate({
        params: { id: copy.id },
        search: { editStop: copy.stops[0]?.id },
        to: "/deliveries/$id",
      });
    },
  });
}
