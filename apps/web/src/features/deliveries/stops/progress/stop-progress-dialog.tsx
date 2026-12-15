import { X } from "lucide-react";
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
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import type {
  DeliveryDetail,
  DeliveryStop,
  StopMilestoneKind,
} from "../../deliveries.types";
import { getStopDisplayName } from "../stop-format";
import { StopProgressForm } from "./stop-progress-editor";

type StopProgressDialogProps = {
  delivery: DeliveryDetail;
  stopId: string;
  stop: DeliveryStop | undefined;
  number: number | undefined;
  type: StopMilestoneKind;
  open: boolean;
  onClose: () => void;
  onClosed: () => void;
};

export function StopProgressDialog({
  delivery,
  stopId,
  stop,
  number,
  type,
  open,
  onClose,
  onClosed,
}: StopProgressDialogProps) {
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  const {
    isPending,
    onDirtyChange,
    onPendingChange,
    requestClose: guardClose,
    reset,
  } = useGuardedClose();

  const name = stop ? getStopDisplayName(stop, number) : "removed stop";

  const milestone = type === "arrival" ? "arrival" : "departure";

  const isCorrection = Boolean(
    stop && (type === "arrival" ? stop.arrivedAt : stop.departedAt)
  );

  function requestClose() {
    const closeOutcome = guardClose();

    if (closeOutcome === "dirty") {
      setConfirmDiscard(true);
    } else if (closeOutcome === "closed") {
      onClose();
    }
  }

  function saved() {
    setConfirmDiscard(false);
    onClose();
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(isOpen) => {
        if (!isOpen) {
          requestClose();
        }
      }}
      onOpenChangeComplete={(isOpen) => {
        if (!isOpen) {
          reset();
          setConfirmDiscard(false);
          onClosed();
        }
      }}
    >
      <DialogContent
        className="max-h-[min(90dvh,48rem)] max-w-lg overflow-y-auto sm:max-w-xl"
        showCloseButton={false}
      >
        <DialogHeader className="mr-8">
          <DialogTitle>
            {isCorrection ? "Correct" : "Record"} {milestone}
          </DialogTitle>
          <DialogDescription>{name}</DialogDescription>
        </DialogHeader>
        <Button
          aria-label="Close progress editor"
          className="absolute top-2 right-2"
          disabled={isPending}
          onClick={requestClose}
          size="icon-sm"
          variant="ghost"
        >
          <X aria-hidden="true" />
        </Button>
        <StopProgressForm
          delivery={delivery}
          key={`${stopId}:${type}`}
          onCancel={requestClose}
          onDirtyChange={onDirtyChange}
          onPendingChange={onPendingChange}
          onSuccess={saved}
          stopId={stopId}
          type={type}
        />
        <AlertDialog
          onOpenChange={(isOpen) => {
            if (!isOpen && isPending) {
              return;
            }

            setConfirmDiscard(isOpen);
          }}
          open={confirmDiscard}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Discard unsaved changes?</AlertDialogTitle>
              <AlertDialogDescription>
                Your {milestone} changes for {name} have not been saved.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Keep editing</AlertDialogCancel>
              <AlertDialogAction
                onClick={() => {
                  onDirtyChange(false);
                  onClose();
                }}
                variant="destructive"
              >
                Discard changes
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </DialogContent>
    </Dialog>
  );
}
