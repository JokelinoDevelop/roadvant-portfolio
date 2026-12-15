import { useGuardedClose } from "@/components/app/use-guarded-close";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import type { CustomerLocation } from "../../customers.types";
import { customerLocationFieldsFrom } from "../shared/customer-location-fields-schema";
import { CustomerLocationForm } from "../shared/customer-location-form";
import type { CustomerLocationFormSection } from "../shared/customer-location-form";
import { useEditCustomerLocation } from "./edit-customer-location.mutation";

const sectionTitles: Record<CustomerLocationFormSection, string> = {
  address: "Edit place",
  arrival: "Edit arrival area",
  hours: "Edit hours and dock notes",
};

const sectionDescriptions: Record<CustomerLocationFormSection, string> = {
  address:
    "Changes apply to stops planned from now on. Existing loads keep the address they were planned with.",
  arrival:
    "A truck inside this area counts as arrived. Make it larger for a big yard.",
  hours: "Shown to whoever plans a stop here, and filled into the stop.",
};

type EditCustomerLocationDialogProps = {
  organizationId: string;
  location: CustomerLocation;
  /** The part of the place to edit, from the row's menu. */
  section: CustomerLocationFormSection;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function EditCustomerLocationDialog({
  organizationId,
  location,
  section,
  open,
  onOpenChange,
}: EditCustomerLocationDialogProps) {
  const { onPendingChange, requestClose } = useGuardedClose();
  const mutation = useEditCustomerLocation(organizationId, location.customerId);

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
          <DialogTitle>{sectionTitles[section]}</DialogTitle>
          <DialogDescription>{sectionDescriptions[section]}</DialogDescription>
        </DialogHeader>
        <CustomerLocationForm
          organizationId={organizationId}
          section={section}
          allowUnchanged={false}
          defaultValues={customerLocationFieldsFrom(location)}
          position={
            location.latitude === null || location.longitude === null
              ? null
              : [location.longitude, location.latitude]
          }
          pending={mutation.isPending}
          submitLabel="Save"
          onSubmit={async (body) => {
            onPendingChange(true);

            try {
              await mutation.mutateAsync({ locationId: location.id, body });
              onOpenChange(false);
            } catch {
              /* Mutation owns the error toast. */
            } finally {
              onPendingChange(false);
            }
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
