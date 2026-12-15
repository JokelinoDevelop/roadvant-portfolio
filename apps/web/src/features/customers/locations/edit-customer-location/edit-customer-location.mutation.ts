import { CustomerLocations } from "@roadvant/api-client";
import type { UpdateCustomerLocationDto } from "@roadvant/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { customersKeys } from "../../customers.queries";

/** Edits a facility; stops already planned from it keep their own copy. */
export function useEditCustomerLocation(
  organizationId: string,
  customerId: string
) {
  const client = useQueryClient();

  return useMutation({
    mutationKey: customersKeys.locationWrites(organizationId, customerId),
    mutationFn: async (variables: {
      locationId: string;
      body: UpdateCustomerLocationDto;
    }) => {
      const { data } = await CustomerLocations.update({
        path: { customerId, locationId: variables.locationId },
        body: variables.body,
        throwOnError: true,
      });

      return data;
    },
    onError: (error) => {
      toast.error(error.message);
    },
    onSuccess: async () => {
      await client.invalidateQueries({
        queryKey: customersKeys.locations(organizationId, customerId),
      });

      toast.success("Location updated.");
    },
  });
}
