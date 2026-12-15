import { CustomerContacts } from "@roadvant/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { customersKeys } from "../../customers.queries";

export function useUnarchiveCustomerContact(
  organizationId: string,
  customerId: string
) {
  const client = useQueryClient();

  return useMutation({
    mutationKey: customersKeys.contactWrites(organizationId, customerId),
    mutationFn: async (variables: { contactId: string }) => {
      const { data } = await CustomerContacts.unarchive({
        path: { customerId, contactId: variables.contactId },
        throwOnError: true,
      });

      return data;
    },
    onError: (error) => {
      toast.error(error.message);
    },
    onSuccess: async (contact) => {
      await client.invalidateQueries({
        queryKey: customersKeys.contacts(organizationId, customerId),
      });

      toast.success(`${contact.name} unarchived.`);
    },
  });
}
