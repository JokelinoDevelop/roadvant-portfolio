import { Customers } from "@roadvant/api-client";
import type { CreateCustomerDto } from "@roadvant/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { setupGuideKeys } from "@/features/onboarding/setup-guide/setup-guide.queries";
import { useIdempotencyKey } from "@/lib/use-idempotency-key";

import { customersKeys } from "../customers.queries";

export function useCreateCustomer(organizationId: string) {
  const client = useQueryClient();

  const idempotency = useIdempotencyKey();

  return useMutation({
    mutationKey: customersKeys.writes(organizationId),
    mutationFn: async (variables: CreateCustomerDto) => {
      const { data } = await Customers.create({
        body: variables,
        headers: idempotency.headersFor(variables),
        throwOnError: true,
      });

      // Only this submission is done; others in flight keep their keys.
      idempotency.forget(variables);

      return data;
    },
    onError: (error) => {
      toast.error(error.message);
    },
    onSuccess: (customer) => {
      // Selection can use the saved record immediately while the directory refreshes.
      client.setQueryData(
        customersKeys.detail(organizationId, customer.id),
        customer
      );

      void client.invalidateQueries({
        queryKey: customersKeys.lists(organizationId),
      });

      // The setup guide ticks this step from the organization's records.
      void client.invalidateQueries({
        queryKey: setupGuideKeys.progress(organizationId),
      });

      toast.success("Customer created.");
    },
  });
}
