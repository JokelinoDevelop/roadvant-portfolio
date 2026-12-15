import { AppButton } from "@/components/app/app-button";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

import type { DeliveryDocument } from "../documents.types";
import { useDeleteDocument } from "./delete-document.mutation";

type DeleteDocumentDialogProps = {
  organizationId: string;
  deliveryId: string;
  document: DeliveryDocument;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function DeleteDocumentDialog({
  organizationId,
  deliveryId,
  document,
  open,
  onOpenChange,
}: DeleteDocumentDialogProps) {
  const remove = useDeleteDocument(organizationId, deliveryId, document.id);

  async function confirm() {
    try {
      await remove.mutateAsync();
      onOpenChange(false);
    } catch {
      // The mutation owns the toast. Keep confirmation available for a retry.
    }
  }

  return (
    <AlertDialog
      onOpenChange={(nextOpen) => {
        if (!remove.isPending) {
          onOpenChange(nextOpen);
        }
      }}
      open={open}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete document?</AlertDialogTitle>
          <AlertDialogDescription>
            {document.displayName} will be removed from this load
            {document.visibleToDriver ? " and from the driver's app" : ""}.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={remove.isPending}>
            Cancel
          </AlertDialogCancel>
          <AppButton
            isLoading={remove.isPending}
            onClick={confirm}
            type="button"
            variant="destructive"
          >
            Delete document
          </AppButton>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
