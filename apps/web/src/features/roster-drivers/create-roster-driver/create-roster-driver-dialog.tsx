import { useGuardedClose } from "@/components/app/use-guarded-close";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import type { RosterDriver } from "../roster-drivers.types";
import { CreateRosterDriverForm } from "./create-roster-driver-form";

type CreateRosterDriverDialogProps = {
  organizationId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated?: (driver: RosterDriver) => void;
};

/** Controlled, so the page button, the ⌘K menu and the driver selector can all open it. */
export function CreateRosterDriverDialog({
  organizationId,
  open,
  onOpenChange,
  onCreated,
}: CreateRosterDriverDialogProps) {
  const { onPendingChange, requestClose } = useGuardedClose();

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next || requestClose() === "closed") {
          onOpenChange(next);
        }
      }}
    >
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Add driver</DialogTitle>
          <DialogDescription className="sr-only">
            Add one of your own drivers.
          </DialogDescription>
        </DialogHeader>
        <CreateRosterDriverForm
          organizationId={organizationId}
          onPendingChange={onPendingChange}
          onCreated={(driver) => {
            onOpenChange(false);
            onCreated?.(driver);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
