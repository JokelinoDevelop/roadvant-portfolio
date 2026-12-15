import { Deliveries } from "@roadvant/api-client";
import type { CreateDeliveryDto } from "@roadvant/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { setupGuideKeys } from "@/features/onboarding/setup-guide/setup-guide.queries";
import { useIdempotencyKey } from "@/lib/use-idempotency-key";

import { carriersKeys } from "../../carriers/carriers.queries";
import { customersKeys } from "../../customers/customers.queries";
import { deliveriesKeys } from "../deliveries.queries";
import type { DeliveryDetail } from "../deliveries.types";
import { loadNumberConflictMessage } from "../shared/load-number-conflict";

/**
 * Creates the load with its stops, under an idempotency key so a create
 * retried after a timeout never makes two. A taken load number is not
 * toasted: the form answers it by asking for the next free number.
 */
export function useCreateDelivery(organizationId: string) {
  const queryClient = useQueryClient();
  const idempotency = useIdempotencyKey();

  return useMutation({
    mutationFn: async (body: CreateDeliveryDto) => {
      const { data } = await Deliveries.create({
        body,
        headers: idempotency.headersFor(body),
        throwOnError: true,
      });

      // Only this submission is done; others in flight keep their keys.
      idempotency.forget(body);

      return data;
    },
    onError: (error) => {
      if (!loadNumberConflictMessage(error)) {
        toast.error(error.message);
      }
    },
    onSuccess: async (delivery) => {
      // The load's page opens next and renders from this.
      queryClient.setQueryData<DeliveryDetail>(
        deliveriesKeys.detail(organizationId, delivery.id),
        delivery
      );

      await queryClient.invalidateQueries({
        queryKey: deliveriesKeys.organizationLists(organizationId),
      });

      // A new load can already carry a carrier, which carrier performance counts.
      void queryClient.invalidateQueries({
        queryKey: carriersKeys.details(organizationId),
      });

      // The setup guide ticks this step from the organization's records.
      void queryClient.invalidateQueries({
        queryKey: setupGuideKeys.progress(organizationId),
      });

      // Customer performance counts this delivery.
      void queryClient.invalidateQueries({
        queryKey: customersKeys.details(organizationId),
      });
    },
  });
}
