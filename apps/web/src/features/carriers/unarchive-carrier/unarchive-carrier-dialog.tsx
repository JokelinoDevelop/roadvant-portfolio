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

import type { Carrier } from "../carriers.types";
import { useUnarchiveCarrier } from "./unarchive-carrier.mutation";

type UnarchiveCarrierDialogProps = {
  organizationId: string;
  carrier: Pick<Carrier, "id" | "name">;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function UnarchiveCarrierDialog({
  organizationId,
  carrier,
  open,
  onOpenChange,
}: UnarchiveCarrierDialogProps) {
  const mutation = useUnarchiveCarrier(organizationId);
  const guard = useGuardedClose();

  async function confirm() {
    guard.onPendingChange(true);

    try {
      await mutation.mutateAsync({ carrierId: carrier.id });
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
          <DialogTitle>Unarchive {carrier.name}?</DialogTitle>
          <DialogDescription>
            This carrier returns to the directory and can be assigned to new
            loads again unless it is blocked.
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
          <Button disabled={mutation.isPending} onClick={confirm}>
            Unarchive carrier
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
