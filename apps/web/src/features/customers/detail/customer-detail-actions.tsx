import { useMutationState } from "@tanstack/react-query";
import { Archive, ArchiveRestore, Pencil, Plus } from "lucide-react";
import { useState } from "react";
import { z } from "zod";

import { MoreMenuTrigger } from "@/components/app/more-menu-trigger";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu";
import { useOpenCreateDelivery } from "@/features/deliveries/create-delivery/create-delivery-provider";
import { useOrganizationPermission } from "@/features/organizations/organization-permissions";

import { ArchiveCustomerDialog } from "../archive-customer/archive-customer-dialog";
import { customersKeys } from "../customers.queries";
import type { Customer } from "../customers.types";
import { EditCustomerDialog } from "../edit-customer/edit-customer-dialog";
import { UnarchiveCustomerDialog } from "../unarchive-customer/unarchive-customer-dialog";

const pendingVariablesSchema = z.object({ customerId: z.string() });

type CustomerDialog = "edit" | "archive" | "unarchive";

type CustomerDetailActionsProps = {
  organizationId: string;
  customer: Customer;
};

/**
 * Edit, archiving behind More, and New load. Each write is confirmed in its
 * own dialog.
 */
export function CustomerDetailActions({
  organizationId,
  customer,
}: CustomerDetailActionsProps) {
  const [activeDialog, setActiveDialog] = useState<CustomerDialog | null>(null);
  const openCreateDelivery = useOpenCreateDelivery();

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

  function dialogProps(dialog: CustomerDialog) {
    return {
      organizationId,
      customer,
      open: activeDialog === dialog,
      onOpenChange: (open: boolean) => {
        if (!open) {
          setActiveDialog(null);
        }
      },
    };
  }

  return (
    <>
      {/* Read-only roles see the customer without edit and archive. */}
      {canManageCustomers ? (
        <>
          <Button
            disabled={pending}
            onClick={() => setActiveDialog("edit")}
            variant="outline"
          >
            <Pencil aria-hidden="true" />
            Edit
          </Button>
          <DropdownMenu>
            <MoreMenuTrigger
              aria-label="More customer actions"
              disabled={pending}
            />
            <DropdownMenuContent align="end" className="w-52">
              {customer.archivedAt ? (
                <DropdownMenuItem onClick={() => setActiveDialog("unarchive")}>
                  <ArchiveRestore aria-hidden="true" />
                  Unarchive customer
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem
                  onClick={() => setActiveDialog("archive")}
                  variant="destructive"
                >
                  <Archive aria-hidden="true" />
                  Archive customer
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
          <EditCustomerDialog {...dialogProps("edit")} />
          <ArchiveCustomerDialog {...dialogProps("archive")} />
          <UnarchiveCustomerDialog {...dialogProps("unarchive")} />
        </>
      ) : null}
      {/* An archived customer can't be chosen for a new load. */}
      {openCreateDelivery && !customer.archivedAt ? (
        <Button onClick={openCreateDelivery}>
          <Plus aria-hidden="true" />
          New load
        </Button>
      ) : null}
    </>
  );
}
