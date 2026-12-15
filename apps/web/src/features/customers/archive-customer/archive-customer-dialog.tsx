import { useGuardedClose } from "@/components/app/use-guarded-close";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import type { Customer } from "../customers.types";
import { useArchiveCustomer } from "./archive-customer.mutation";

type ArchiveCustomerDialogProps = {
  organizationId: string;
  customer: Customer;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function ArchiveCustomerDialog({
  organizationId,
  customer,
  open,
  onOpenChange,
}: ArchiveCustomerDialogProps) {
  const mutation = useArchiveCustomer(organizationId);
  const guard = useGuardedClose();
  async function archive() {
    guard.onPendingChange(true);

    try {
      await mutation.mutateAsync({ customerId: customer.id });
      onOpenChange(false);
    } catch {
      /* Mutation owns the error toast. */
    } finally {
      guard.onPendingChange(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next || guard.requestClose() === "closed") {
          onOpenChange(next);
        }
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Archive {customer.name}?</DialogTitle>
          <DialogDescription>
            Existing deliveries keep this customer. Archived customers are
            unavailable for new assignments.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose
            render={
              <Button variant="outline" disabled={mutation.isPending}>
                Cancel
              </Button>
            }
          />
          <Button
            variant="destructive"
            disabled={mutation.isPending}
            onClick={archive}
          >
            Archive customer
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
