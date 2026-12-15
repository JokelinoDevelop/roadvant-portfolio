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
import { useUnarchiveCustomer } from "./unarchive-customer.mutation";

type UnarchiveCustomerDialogProps = {
  organizationId: string;
  customer: Customer;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function UnarchiveCustomerDialog({
  organizationId,
  customer,
  open,
  onOpenChange,
}: UnarchiveCustomerDialogProps) {
  const mutation = useUnarchiveCustomer(organizationId);
  const guard = useGuardedClose();
  async function unarchive() {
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
          <DialogTitle>Unarchive {customer.name}?</DialogTitle>
          <DialogDescription>
            This customer will be available for new delivery assignments again.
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
          <Button disabled={mutation.isPending} onClick={unarchive}>
            Unarchive customer
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
