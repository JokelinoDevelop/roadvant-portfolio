import { useState } from "react";

import type { Customer } from "../customers.types";
import { CustomerForm } from "../shared/customer-form";
import type { CustomerFormSection } from "../shared/customer-form";
import { useDefaultCurrency } from "../shared/use-default-currency";
import { editCustomerFormOptions } from "./edit-customer-form.options";
import { useEditCustomer } from "./edit-customer.mutation";

type EditCustomerFormProps = {
  organizationId: string;
  customer: Customer;
  /** The part of the profile being edited. */
  section: CustomerFormSection;
  onPendingChange: (pending: boolean) => void;
  onSuccess: () => void;
};

export function EditCustomerForm({
  organizationId,
  customer,
  section,
  onPendingChange,
  onSuccess,
}: EditCustomerFormProps) {
  const defaultCurrency = useDefaultCurrency(organizationId);

  // oxlint-disable-next-line react/hook-use-state -- Preserve the editor baseline across list refetches.
  const [options] = useState(() =>
    editCustomerFormOptions(customer, defaultCurrency)
  );

  const mutation = useEditCustomer(organizationId);

  return (
    <CustomerForm
      {...options}
      organizationId={organizationId}
      pending={mutation.isPending}
      section={section}
      submitLabel="Save"
      onSubmit={async (body) => {
        onPendingChange(true);

        try {
          await mutation.mutateAsync({ customerId: customer.id, body });
          onSuccess();
        } catch {
          /* Mutation owns the error toast. */
        } finally {
          onPendingChange(false);
        }
      }}
    />
  );
}
