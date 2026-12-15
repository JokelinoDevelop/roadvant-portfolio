import { useMutationState } from "@tanstack/react-query";
import { Archive, ArchiveRestore, Pencil } from "lucide-react";
import { z } from "zod";

import { RowMoreMenu } from "@/components/table/row-more-menu";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { useOrganizationPermission } from "@/features/organizations/organization-permissions";

import { customersKeys } from "../customers.queries";
import type { Customer } from "../customers.types";
import { useShowCustomerRowDialog } from "./customers-row-dialogs";
import type { CustomerRowDialog } from "./customers-row-dialogs";

const pendingVariablesSchema = z.object({ customerId: z.string() });

type CustomersRowActionsProps = {
  organizationId: string;
  customer: Customer;
};

/**
 * Edit and archive behind the row's More, for roles that may do either; the
 * row itself opens the customer. Each write has its dialog, which the
 * table's `CustomersRowDialogsProvider` holds.
 */
export function CustomersRowActions({
  organizationId,
  customer,
}: CustomersRowActionsProps) {
  const showDialog = useShowCustomerRowDialog();

  const canManageCustomers = useOrganizationPermission({
    customer: ["manage"],
  });

  const pendingIds = useMutationState({
    filters: {
      mutationKey: customersKeys.writes(organizationId),
      status: "pending",
    },
    select: (mutation) =>
      pendingVariablesSchema.safeParse(mutation.state.variables).data
        ?.customerId,
  });

  const pending = pendingIds.includes(customer.id);

  function open(dialog: CustomerRowDialog) {
    showDialog({ customer, dialog });
  }

  // Read-only roles have nothing to do here but open the row.
  if (!canManageCustomers) {
    return null;
  }

  return (
    <RowMoreMenu disabled={pending} label={`More actions for ${customer.name}`}>
      <DropdownMenuItem onClick={() => open("edit")}>
        <Pencil aria-hidden="true" />
        Edit customer
      </DropdownMenuItem>
      {customer.archivedAt ? (
        <DropdownMenuItem onClick={() => open("unarchive")}>
          <ArchiveRestore aria-hidden="true" />
          Unarchive customer
        </DropdownMenuItem>
      ) : (
        <DropdownMenuItem onClick={() => open("archive")} variant="destructive">
          <Archive aria-hidden="true" />
          Archive customer
        </DropdownMenuItem>
      )}
    </RowMoreMenu>
  );
}
