import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import type { DeliveryDocument } from "../documents.types";
import { EditDocumentForm } from "./edit-document-form";

type EditDocumentDialogProps = {
  organizationId: string;
  deliveryId: string;
  document: DeliveryDocument;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function EditDocumentDialog({
  organizationId,
  deliveryId,
  document,
  open,
  onOpenChange,
}: EditDocumentDialogProps) {
  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Edit document</DialogTitle>
          <DialogDescription>
            Rename the document or change what kind of paperwork it is.
          </DialogDescription>
        </DialogHeader>
        <EditDocumentForm
          deliveryId={deliveryId}
          document={document}
          onSaved={() => onOpenChange(false)}
          organizationId={organizationId}
        />
      </DialogContent>
    </Dialog>
  );
}
