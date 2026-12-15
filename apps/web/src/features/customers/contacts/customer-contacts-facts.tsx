import { useMutationState, useQuery } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";

import {
  FactsEmpty,
  FactsLink,
  FactsSection,
} from "@/components/app/facts-panel";
import { DataTableError } from "@/components/table/data-table-error";
import { Skeleton } from "@/components/ui/skeleton";
import { useOrganizationPermission } from "@/features/organizations/organization-permissions";

import { customersKeys, customersQueries } from "../customers.queries";
import type { Customer } from "../customers.types";
import { CreateCustomerContactDialog } from "./create-customer-contact/create-customer-contact-dialog";
import { CustomerContactRow } from "./customer-contact-row";

const pendingVariablesSchema = z.object({ contactId: z.string() });

type CustomerContactsFactsProps = {
  organizationId: string;
  customer: Pick<Customer, "id" | "name">;
};

/**
 * The people at the customer, in the facts beside its page. Their emails
 * are suggested when sharing tracking. Archived people stay out of the way
 * behind a link that shows only while there are some.
 */
export function CustomerContactsFacts({
  organizationId,
  customer,
}: CustomerContactsFactsProps) {
  const { archivedContacts } = useSearch({
    from: "/_protected/customers/$customerId",
  });

  const navigate = useNavigate({ from: "/customers/$customerId" });
  const [adding, setAdding] = useState(false);

  const canManageCustomers = useOrganizationPermission({
    customer: ["manage"],
  });

  // Always with the archived ones, so the link can say how many there are.
  const { data, error, isError, isPending, refetch } = useQuery(
    customersQueries.contacts(organizationId, customer.id, true)
  );

  const archivedCount =
    data?.filter((contact) => contact.archivedAt).length ?? 0;

  const shown = archivedContacts
    ? data
    : data?.filter((contact) => !contact.archivedAt);

  const pendingIds = useMutationState({
    filters: {
      mutationKey: customersKeys.contactWrites(organizationId, customer.id),
      status: "pending",
    },
    select: (mutation) =>
      pendingVariablesSchema.safeParse(mutation.state.variables).data
        ?.contactId,
  });

  return (
    <FactsSection
      action={
        canManageCustomers ? (
          <FactsLink aria-label="Add contact" onClick={() => setAdding(true)}>
            Add
          </FactsLink>
        ) : null
      }
      title="Contacts"
    >
      {isPending ? <Skeleton className="h-10" /> : null}
      {isError ? (
        <DataTableError
          description="Check your connection and try loading them again."
          error={error}
          onRetry={() => {
            void refetch();
          }}
          title="Couldn't load contacts"
        />
      ) : null}
      {shown?.length === 0 ? (
        <FactsEmpty
          detail="The people you ship, receive and bill with. Their emails are suggested when you share tracking."
          onAdd={canManageCustomers ? () => setAdding(true) : undefined}
          title="No contacts yet"
        />
      ) : null}
      {shown && shown.length > 0 ? (
        <ul className="grid gap-3.5">
          {shown.map((contact) => (
            <CustomerContactRow
              contact={contact}
              key={contact.id}
              organizationId={organizationId}
              pending={pendingIds.includes(contact.id)}
            />
          ))}
        </ul>
      ) : null}
      {archivedCount > 0 ? (
        <button
          className="text-muted-foreground text-meta focus-visible:ring-ring/40 justify-self-start rounded-sm underline-offset-4 outline-none hover:underline focus-visible:ring-2"
          onClick={() => {
            void navigate({
              resetScroll: false,
              search: (previous) => ({
                ...previous,
                archivedContacts: !archivedContacts,
              }),
            });
          }}
          type="button"
        >
          {archivedContacts
            ? "Hide archived"
            : `Show ${archivedCount} archived`}
        </button>
      ) : null}
      <CreateCustomerContactDialog
        customer={customer}
        onOpenChange={setAdding}
        open={adding}
        organizationId={organizationId}
      />
    </FactsSection>
  );
}
