import { useGuardedClose } from "@/components/app/use-guarded-close";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import type { DeliveryDetail } from "../deliveries.types";
import { EditDetailsForm } from "./edit-details-form";
import { editDetailsSectionTitles } from "./edit-details-sections";
import type { EditDetailsSection } from "./edit-details-sections";

type EditDetailsDialogProps = {
  delivery: DeliveryDetail;
  /** The part being edited; the dialog shows only its fields. */
  section: EditDetailsSection;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

const DESCRIPTIONS: Record<EditDetailsSection, string> = {
  assignment: "Who runs the load, and the truck and trailer it moves on.",
  load: "The customer, their reference and what is being carried.",
  rates: "What the customer pays and what the load costs to move.",
};

/** One part of the load, opened from its section of the facts panel. */
export function EditDetailsDialog({
  delivery,
  section,
  open,
  onOpenChange,
}: EditDetailsDialogProps) {
  const { onPendingChange, requestClose } = useGuardedClose();

  return (
    <Dialog
      onOpenChange={(nextOpen) => {
        if (nextOpen) {
          onOpenChange(true);

          return;
        }

        if (requestClose() === "closed") {
          onOpenChange(false);
        }
      }}
      open={open}
    >
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{editDetailsSectionTitles[section]}</DialogTitle>
          <DialogDescription>{DESCRIPTIONS[section]}</DialogDescription>
        </DialogHeader>
        <EditDetailsForm
          delivery={delivery}
          onPendingChange={onPendingChange}
          onSuccess={() => onOpenChange(false)}
          section={section}
        />
      </DialogContent>
    </Dialog>
  );
}
