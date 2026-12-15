import { createContext, useContext } from "react";
import type { ReactNode } from "react";

import { useDialogState } from "@/components/app/use-dialog-state";

import { ArchiveCustomerDialog } from "../archive-customer/archive-customer-dialog";
import type { Customer } from "../customers.types";
import { EditCustomerDialog } from "../edit-customer/edit-customer-dialog";
import { UnarchiveCustomerDialog } from "../unarchive-customer/unarchive-customer-dialog";

export type CustomerRowDialog = "edit" | "archive" | "unarchive";

type OpenRowDialog = { customer: Customer; dialog: CustomerRowDialog };

const ShowCustomerRowDialogContext = createContext<
  ((opened: OpenRowDialog) => void) | null
>(null);

type CustomersRowDialogsProviderProps = {
  organizationId: string;
  children: ReactNode;
};

/**
 * Holds the dialogs the table's rows open. They live beside the table, not in
 * the row: a save can take the row out of the open view (archived, or renamed
 * out of the search), and a dialog in that row would vanish with it instead of
 * closing.
 */
export function CustomersRowDialogsProvider({
  organizationId,
  children,
}: CustomersRowDialogsProviderProps) {
  // The customer stays after closing, so the dialog can animate out.
  const { hide, open, payload, show } = useDialogState<OpenRowDialog>();

  function dialogProps(dialog: CustomerRowDialog, customer: Customer) {
    return {
      organizationId,
      customer,
      open: open && payload?.dialog === dialog,
      onOpenChange: (next: boolean) => {
        if (!next) {
          hide();
        }
      },
    };
  }

  return (
    <ShowCustomerRowDialogContext value={show}>
      {children}
      {payload ? (
        <>
          <EditCustomerDialog {...dialogProps("edit", payload.customer)} />
          <UnarchiveCustomerDialog
            {...dialogProps("unarchive", payload.customer)}
          />
          <ArchiveCustomerDialog
            {...dialogProps("archive", payload.customer)}
          />
        </>
      ) : null}
    </ShowCustomerRowDialogContext>
  );
}

/** Opens one of a row's dialogs for its customer. */
export function useShowCustomerRowDialog() {
  const show = useContext(ShowCustomerRowDialogContext);

  if (!show) {
    throw new Error(
      "useShowCustomerRowDialog needs a CustomersRowDialogsProvider above it."
    );
  }

  return show;
}
