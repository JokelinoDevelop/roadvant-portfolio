import { useGuardedClose } from "@/components/app/use-guarded-close";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import type { Carrier } from "../carriers.types";
import { CreateCarrierForm } from "./create-carrier-form";

type CreateCarrierDialogProps = {
  organizationId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated?: (carrier: Carrier) => void;
};

/** Controlled, so the page button, the ⌘K menu and the carrier selector can all open it. */
export function CreateCarrierDialog({
  organizationId,
  open,
  onOpenChange,
  onCreated,
}: CreateCarrierDialogProps) {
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
          <DialogTitle>Add carrier</DialogTitle>
          <DialogDescription className="sr-only">
            Add a trucking company you hire to move loads.
          </DialogDescription>
        </DialogHeader>
        <CreateCarrierForm
          organizationId={organizationId}
          onPendingChange={onPendingChange}
          onCreated={(carrier) => {
            onOpenChange(false);
            onCreated?.(carrier);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
