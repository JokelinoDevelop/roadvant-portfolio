import { useState } from "react";

import type { Customer } from "../customers.types";
import { CustomerForm } from "../shared/customer-form";
import { useDefaultCurrency } from "../shared/use-default-currency";
import { createCustomerFormOptions } from "./create-customer-form.options";
import {
  CreateCustomerTeamsField,
  useNewCustomerTeamChoices,
} from "./create-customer-teams-field";
import { useCreateCustomer } from "./create-customer.mutation";

type CreateCustomerFormProps = {
  organizationId: string;
  onPendingChange: (pending: boolean) => void;
  onCreated: (customer: Customer) => void;
};

export function CreateCustomerForm({
  organizationId,
  onPendingChange,
  onCreated,
}: CreateCustomerFormProps) {
  const mutation = useCreateCustomer(organizationId);
  const defaultCurrency = useDefaultCurrency(organizationId);
  const teamChoices = useNewCustomerTeamChoices(organizationId);
  const [teamIds, setTeamIds] = useState<string[]>([]);
  const [teamError, setTeamError] = useState<string | null>(null);

  return (
    <CustomerForm
      {...createCustomerFormOptions(defaultCurrency)}
      organizationId={organizationId}
      pending={mutation.isPending}
      section="company"
      submitLabel="Add customer"
      onSubmit={async (values) => {
        if (teamChoices.required && teamIds.length === 0) {
          setTeamError("Choose a team for this customer.");

          return;
        }

        onPendingChange(true);

        try {
          const customer = await mutation.mutateAsync(
            // Without a choice the API applies the creator's only team, if any.
            teamIds.length > 0 ? { ...values, teamIds } : values
          );

          onCreated(customer);
        } catch {
          /* The mutation reports the error; retain the draft. */
        } finally {
          onPendingChange(false);
        }
      }}
    >
      {teamChoices.shown ? (
        <CreateCustomerTeamsField
          choices={teamChoices.choices}
          disabled={mutation.isPending}
          error={teamError}
          onChange={(next) => {
            setTeamIds(next);
            setTeamError(null);
          }}
          required={teamChoices.required}
          selected={teamIds}
        />
      ) : null}
    </CustomerForm>
  );
}
