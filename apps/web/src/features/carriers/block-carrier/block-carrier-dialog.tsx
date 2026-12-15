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
import { useBlockCarrier } from "./block-carrier.mutation";

type BlockCarrierDialogProps = {
  organizationId: string;
  carrier: Pick<Carrier, "id" | "name">;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function BlockCarrierDialog({
  organizationId,
  carrier,
  open,
  onOpenChange,
}: BlockCarrierDialogProps) {
  const mutation = useBlockCarrier(organizationId);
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
          <DialogTitle>Block {carrier.name}?</DialogTitle>
          <DialogDescription>
            Existing loads keep this carrier, but it can&apos;t be assigned to
            new loads until it is unblocked. Use this for safety, fraud or
            service problems.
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
            disabled={mutation.isPending}
            onClick={confirm}
            variant="destructive"
          >
            Block carrier
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
