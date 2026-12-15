import { useGuardedClose } from "@/components/app/use-guarded-close";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import type { Carrier } from "../carriers.types";
import type { CarrierFormSection } from "../shared/carrier-form";
import { EditCarrierForm } from "./edit-carrier-form";

const sectionTitles: Record<CarrierFormSection, string> = {
  authority: "Edit authority",
  contact: "Edit contact",
  notes: "Edit notes",
  terms: "Edit detention terms",
};

/** What changing a part does, where that is not plain from its fields. */
const sectionDescriptions: Partial<Record<CarrierFormSection, string>> = {
  terms:
    "What this carrier is owed when a truck waits. Empty uses the customer's terms.",
};

type EditCarrierDialogProps = {
  organizationId: string;
  carrier: Carrier;
  /** One part of the profile, from its Edit on the carrier's page. */
  section?: CarrierFormSection;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function EditCarrierDialog({
  organizationId,
  carrier,
  section,
  open,
  onOpenChange,
}: EditCarrierDialogProps) {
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
          <DialogTitle>
            {section ? sectionTitles[section] : "Edit carrier"}
          </DialogTitle>
          <DialogDescription
            className={
              section && sectionDescriptions[section] ? undefined : "sr-only"
            }
          >
            {section
              ? (sectionDescriptions[section] ??
                `${sectionTitles[section]} for ${carrier.name}.`)
              : `Edit ${carrier.name}.`}
          </DialogDescription>
        </DialogHeader>
        <EditCarrierForm
          organizationId={organizationId}
          carrier={carrier}
          section={section}
          onPendingChange={onPendingChange}
          onSuccess={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}
