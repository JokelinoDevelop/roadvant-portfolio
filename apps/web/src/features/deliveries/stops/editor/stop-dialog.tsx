import { useState } from "react";

import { useGuardedClose } from "@/components/app/use-guarded-close";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import type { DeliveryDetail, DeliveryStop } from "../../deliveries.types";
import { getStopDisplayName } from "../stop-format";
import { CreateStopForm } from "./create-stop-form";
import { EditStopForm } from "./edit-stop-form";

type StopDialogProps = {
  delivery: DeliveryDetail;
  /** The stop being edited; absent while adding one. */
  stop?: DeliveryStop;
  onClose: () => void;
  onClosed: () => void;
  open: boolean;
  /** Whether there is a stop (or a new one) to show a form for. */
  hasEditor: boolean;
};

/**
 * Adds a stop to the load or edits one, in a small dialog. Closing with
 * unsaved changes asks first.
 */
export function StopDialog({
  delivery,
  stop,
  onClose,
  onClosed,
  open,
  hasEditor,
}: StopDialogProps) {
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  const {
    onDirtyChange,
    onPendingChange,
    requestClose: guardClose,
    reset,
  } = useGuardedClose();

  function requestClose() {
    const closeOutcome = guardClose();

    if (closeOutcome === "dirty") {
      setConfirmDiscard(true);
    } else if (closeOutcome === "closed") {
      onClose();
    }
  }

  let description = "The first stop on this load.";

  if (stop) {
    description = getStopDisplayName(stop, stop.position + 1);
  } else if (delivery.stops.length) {
    description = `Added after stop ${delivery.stops.length}.`;
  }

  return (
    <Dialog
      open={open}
      onOpenChangeComplete={(isOpen) => {
        if (!isOpen) {
          reset();
          setConfirmDiscard(false);
          onClosed();
        }
      }}
      onOpenChange={(isOpen) => {
        if (!isOpen) {
          requestClose();
        }
      }}
    >
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>
            {stop ? `Edit stop ${stop.position + 1}` : "Add stop"}
          </DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {hasEditor && !stop ? (
          <CreateStopForm
            delivery={delivery}
            onSuccess={onClose}
            onCancel={requestClose}
            onPendingChange={onPendingChange}
            onDirtyChange={onDirtyChange}
          />
        ) : null}
        {hasEditor && stop ? (
          <EditStopForm
            // The form keeps its opening snapshot in state, so a payload that changes
            // while the dialog is still animating out has to remount it —
            // otherwise the next stop opens holding the previous stop's values.
            key={stop.id}
            delivery={delivery}
            stop={stop}
            onSuccess={onClose}
            onCancel={requestClose}
            onPendingChange={onPendingChange}
            onDirtyChange={onDirtyChange}
          />
        ) : null}
        <AlertDialog open={confirmDiscard} onOpenChange={setConfirmDiscard}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Discard unsaved changes?</AlertDialogTitle>
              <AlertDialogDescription>
                Your changes to this stop have not been saved.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Keep editing</AlertDialogCancel>
              <AlertDialogAction variant="destructive" onClick={onClose}>
                Discard changes
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </DialogContent>
    </Dialog>
  );
}
