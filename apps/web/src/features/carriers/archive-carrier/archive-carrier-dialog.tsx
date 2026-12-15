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
import { useArchiveCarrier } from "./archive-carrier.mutation";

type ArchiveCarrierDialogProps = {
  organizationId: string;
  carrier: Pick<Carrier, "id" | "name">;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function ArchiveCarrierDialog({
  organizationId,
  carrier,
  open,
  onOpenChange,
}: ArchiveCarrierDialogProps) {
  const mutation = useArchiveCarrier(organizationId);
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
          <DialogTitle>Archive {carrier.name}?</DialogTitle>
          <DialogDescription>
            Existing loads keep this carrier. Archived carriers can&apos;t be
            assigned to new loads.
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
            Archive carrier
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
