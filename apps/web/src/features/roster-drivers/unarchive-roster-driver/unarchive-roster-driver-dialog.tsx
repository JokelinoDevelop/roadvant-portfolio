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
import { useUnarchiveRosterDriver } from "./unarchive-roster-driver.mutation";

type UnarchiveRosterDriverDialogProps = {
  organizationId: string;
  driver: Pick<RosterDriver, "id" | "name">;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function UnarchiveRosterDriverDialog({
  organizationId,
  driver,
  open,
  onOpenChange,
}: UnarchiveRosterDriverDialogProps) {
  const mutation = useUnarchiveRosterDriver(organizationId);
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
          <DialogTitle>Unarchive {driver.name}?</DialogTitle>
          <DialogDescription>
            This driver returns to the roster and can be given new loads again.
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
            Unarchive driver
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
