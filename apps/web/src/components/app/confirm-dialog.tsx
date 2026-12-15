import type { ReactNode } from "react";

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";

type ConfirmDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** After the close animation, so a payload can outlive it. */
  onOpenChangeComplete?: (open: boolean) => void;
  /** The question: "Snooze CRF-10542 for 1 hour?" */
  title: string;
  /** What happens on yes, in a sentence. */
  description: ReactNode;
  /** The yes button, named for the action: "Snooze". */
  confirmLabel: string;
  /** Colours the yes button for an action that takes something away. */
  destructive?: boolean;
  onConfirm: () => void;
};

/**
 * Asks before a one-click action changes something. Confirming runs the
 * action and closes; its own hook reports how it went.
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  onOpenChangeComplete,
  title,
  description,
  confirmLabel,
  destructive = false,
  onConfirm,
}: ConfirmDialogProps) {
  return (
    <AlertDialog
      onOpenChange={onOpenChange}
      onOpenChangeComplete={onOpenChangeComplete}
      open={open}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <Button
            onClick={() => {
              onConfirm();
              onOpenChange(false);
            }}
            type="button"
            variant={destructive ? "destructive" : "default"}
          >
            {confirmLabel}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
