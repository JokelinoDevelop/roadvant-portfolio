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
import { useUnblockCarrier } from "./unblock-carrier.mutation";

type UnblockCarrierDialogProps = {
  organizationId: string;
  carrier: Pick<Carrier, "id" | "name">;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function UnblockCarrierDialog({
  organizationId,
  carrier,
  open,
  onOpenChange,
}: UnblockCarrierDialogProps) {
  const mutation = useUnblockCarrier(organizationId);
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
          <DialogTitle>Unblock {carrier.name}?</DialogTitle>
          <DialogDescription>
            This carrier can be assigned to new loads again.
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
            Unblock carrier
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
