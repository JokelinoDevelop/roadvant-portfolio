import { CustomerContacts } from "@roadvant/api-client";
import type { CreateCustomerContactDto } from "@roadvant/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { customersKeys } from "../../customers.queries";

/** Adds a person at the customer. An email the customer already has is a 409. */
export function useCreateCustomerContact(
  organizationId: string,
  customerId: string
) {
  const client = useQueryClient();

  return useMutation({
    mutationFn: async (body: CreateCustomerContactDto) => {
      const { data } = await CustomerContacts.create({
        path: { customerId },
        body,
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

      toast.success(`${contact.name} saved to the customer's contacts.`);
    },
  });
}
