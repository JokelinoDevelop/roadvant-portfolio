import { Customers } from "@roadvant/api-client";
import type { UpdateCustomerDto } from "@roadvant/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { deliveriesKeys } from "@/features/deliveries/deliveries.queries";

import { customersKeys } from "../customers.queries";

export function useEditCustomer(organizationId: string) {
  const client = useQueryClient();

  return useMutation({
    mutationKey: customersKeys.writes(organizationId),
    mutationFn: async (variables: {
      customerId: string;
      body: UpdateCustomerDto;
    }) => {
      const { data } = await Customers.update({
        path: { id: variables.customerId },
        body: variables.body,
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

      toast.success("Customer updated.");
    },
  });
}
