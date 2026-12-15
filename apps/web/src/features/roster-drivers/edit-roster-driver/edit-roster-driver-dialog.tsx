import { useGuardedClose } from "@/components/app/use-guarded-close";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import type { RosterDriver } from "../roster-drivers.types";
import type { RosterDriverFormSection } from "../shared/roster-driver-form";
import { EditRosterDriverForm } from "./edit-roster-driver-form";

const sectionTitles: Record<RosterDriverFormSection, string> = {
  contact: "Edit contact",
  equipment: "Edit equipment",
  homeBase: "Edit home base",
  notes: "Edit notes",
};

/** What changing a part does, where that is not plain from its fields. */
const sectionDescriptions: Partial<Record<RosterDriverFormSection, string>> = {
  equipment:
    "Changes apply to new loads. Loads already planned keep their truck and trailer numbers.",
};

type EditRosterDriverDialogProps = {
  organizationId: string;
  driver: RosterDriver;
  /** One part of the profile, from its Edit on the driver's page. */
  section?: RosterDriverFormSection;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function EditRosterDriverDialog({
  organizationId,
  driver,
  section,
  open,
  onOpenChange,
}: EditRosterDriverDialogProps) {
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
            {section ? sectionTitles[section] : "Edit driver"}
          </DialogTitle>
          <DialogDescription
            className={
              section && !sectionDescriptions[section] ? "sr-only" : undefined
            }
          >
            {section
              ? (sectionDescriptions[section] ??
                `${sectionTitles[section]} for ${driver.name}.`)
              : "Changes apply to new loads. Loads already planned keep their truck and trailer numbers."}
          </DialogDescription>
        </DialogHeader>
        <EditRosterDriverForm
          organizationId={organizationId}
          driver={driver}
          section={section}
          onPendingChange={onPendingChange}
          onSuccess={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}
