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

import type { RosterDriver } from "../roster-drivers.types";
import { useArchiveRosterDriver } from "./archive-roster-driver.mutation";

type ArchiveRosterDriverDialogProps = {
  organizationId: string;
  driver: Pick<RosterDriver, "id" | "name">;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function ArchiveRosterDriverDialog({
  organizationId,
  driver,
  open,
  onOpenChange,
}: ArchiveRosterDriverDialogProps) {
  const mutation = useArchiveRosterDriver(organizationId);
  const guard = useGuardedClose();

  async function confirm() {
    guard.onPendingChange(true);

    try {
      await mutation.mutateAsync({ rosterDriverId: driver.id });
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
          <DialogTitle>Archive {driver.name}?</DialogTitle>
          <DialogDescription>
            Loads they already run keep them. Archived drivers can&apos;t be
            given new loads.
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
            Archive driver
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
