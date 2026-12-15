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

import { CreateDeliveryForm } from "./create-delivery-form";

type CreateDeliveryDialogProps = {
  organizationId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

/**
 * The new load dialog. Controlled, so the New load button, the `C` shortcut,
 * the command menu and the setup guide all open the same one. Closing it
 * with something entered asks first, since nothing is saved until the load
 * is created.
 */
export function CreateDeliveryDialog({
  organizationId,
  open,
  onOpenChange,
}: CreateDeliveryDialogProps) {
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
      onOpenChange(false);
    }
  }

  return (
    <Dialog
      onOpenChange={(next) => {
        if (next) {
          onOpenChange(true);
        } else {
          requestClose();
        }
      }}
      onOpenChangeComplete={(isOpen) => {
        if (!isOpen) {
          reset();
          setConfirmDiscard(false);
        }
      }}
      open={open}
    >
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-xl lg:max-w-[58rem]">
        <DialogHeader>
          <DialogTitle>New load</DialogTitle>
          <DialogDescription className="sr-only">
            Choose the customer, then where and when the load picks up and
            delivers, and who drives it if you know.
          </DialogDescription>
        </DialogHeader>
        <CreateDeliveryForm
          onCancel={requestClose}
          onCreated={() => onOpenChange(false)}
          onDirtyChange={onDirtyChange}
          onPendingChange={onPendingChange}
          organizationId={organizationId}
        />
        <AlertDialog onOpenChange={setConfirmDiscard} open={confirmDiscard}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Discard this load?</AlertDialogTitle>
              <AlertDialogDescription>
                It has not been created yet, so what you entered will be lost.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Keep editing</AlertDialogCancel>
              <AlertDialogAction
                onClick={() => onOpenChange(false)}
                variant="destructive"
              >
                Discard load
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </DialogContent>
    </Dialog>
  );
}
