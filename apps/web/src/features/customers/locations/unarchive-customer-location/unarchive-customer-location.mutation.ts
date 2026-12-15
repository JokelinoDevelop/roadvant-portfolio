import { CustomerLocations } from "@roadvant/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { customersKeys } from "../../customers.queries";

export function useUnarchiveCustomerLocation(
  organizationId: string,
  customerId: string
) {
  const client = useQueryClient();

  return useMutation({
    mutationKey: customersKeys.locationWrites(organizationId, customerId),
    mutationFn: async (variables: { locationId: string }) => {
      const { data } = await CustomerLocations.unarchive({
        path: { customerId, locationId: variables.locationId },
        throwOnError: true,
      });

      return data;
    },
    onError: (error) => {
      toast.error(error.message);
    },
    onSuccess: async (location) => {
      await client.invalidateQueries({
        queryKey: customersKeys.locations(organizationId, customerId),
      });

      toast.success(`${location.name} unarchived.`);
    },
  });
}
