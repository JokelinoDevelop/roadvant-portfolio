import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import { DuplicateDeliveryForm } from "./duplicate-delivery-form";

/** The delivery being copied. */
export type DuplicateSource = { id: string; loadNumber: string };

type DuplicateDeliveryDialogProps = {
  organizationId: string;
  source: DuplicateSource | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onOpenChangeComplete?: (open: boolean) => void;
};

export function DuplicateDeliveryDialog({
  organizationId,
  source,
  open,
  onOpenChange,
  onOpenChangeComplete,
}: DuplicateDeliveryDialogProps) {
  return (
    <Dialog
      onOpenChange={onOpenChange}
      onOpenChangeComplete={onOpenChangeComplete}
      open={open}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            Duplicate {source?.loadNumber ?? "delivery"}
          </DialogTitle>
          <DialogDescription>
            Copies the customer, references, load details and stops. Dates, the
            driver, tracking and documents are not copied.
          </DialogDescription>
        </DialogHeader>
        {source ? (
          <DuplicateDeliveryForm
            onDuplicated={() => onOpenChange(false)}
            organizationId={organizationId}
            sourceDeliveryId={source.id}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
