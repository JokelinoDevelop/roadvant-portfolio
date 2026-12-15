import { CustomerLocations } from "@roadvant/api-client";
import type { CreateCustomerLocationDto } from "@roadvant/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { useIdempotencyKey } from "@/lib/use-idempotency-key";

import { customersKeys } from "../../customers.queries";

/**
 * Saves a customer facility, from the customer page or from a typed stop
 * address. The API geocodes it after saving.
 */
export function useCreateCustomerLocation(
  organizationId: string,
  customerId: string
) {
  const client = useQueryClient();

  const idempotency = useIdempotencyKey();

  return useMutation({
    mutationFn: async (body: CreateCustomerLocationDto) => {
      const { data } = await CustomerLocations.create({
        path: { customerId },
        body,
        headers: idempotency.headersFor(body),
        throwOnError: true,
      });

      // Only this submission is done; others in flight keep their keys.
      idempotency.forget(body);

      return data;
    },
    onError: (error) => {
      toast.error(error.message);
    },
    onSuccess: async (location) => {
      await client.invalidateQueries({
        queryKey: customersKeys.locations(organizationId, customerId),
      });

      toast.success(`${location.name} saved to the customer's locations.`);
    },
  });
}
