import { CustomerContacts } from "@roadvant/api-client";
import type { UpdateCustomerContactDto } from "@roadvant/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { customersKeys } from "../../customers.queries";

export function useEditCustomerContact(
  organizationId: string,
  customerId: string
) {
  const client = useQueryClient();

  return useMutation({
    mutationKey: customersKeys.contactWrites(organizationId, customerId),
    mutationFn: async (variables: {
      contactId: string;
      body: UpdateCustomerContactDto;
    }) => {
      const { data } = await CustomerContacts.update({
        path: { customerId, contactId: variables.contactId },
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
        queryKey: customersKeys.contacts(organizationId, customerId),
      });

      toast.success("Contact updated.");
    },
  });
}
