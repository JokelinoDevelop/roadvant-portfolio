import { Customers } from "@roadvant/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { deliveriesKeys } from "@/features/deliveries/deliveries.queries";

import { customersKeys } from "../customers.queries";

export function useUnarchiveCustomer(organizationId: string) {
  const client = useQueryClient();

  return useMutation({
    mutationKey: customersKeys.writes(organizationId),
    mutationFn: async (variables: { customerId: string }) => {
      const { data } = await Customers.unarchive({
        path: { id: variables.customerId },
        throwOnError: true,
      });

      return data;
    },
    onError: (error) => {
      toast.error(error.message);
    },
    onSuccess: async (customer) => {
      client.setQueryData(
        customersKeys.detail(organizationId, customer.id),
        customer
      );

      await Promise.all([
        client.invalidateQueries({
          queryKey: customersKeys.lists(organizationId),
        }),
        client.invalidateQueries({
          queryKey: deliveriesKeys.organizationLists(organizationId),
        }),
        client.invalidateQueries({
          queryKey: deliveriesKeys.organizationDetails(organizationId),
        }),
      ]);

      toast.success("Customer unarchived.");
    },
  });
}
