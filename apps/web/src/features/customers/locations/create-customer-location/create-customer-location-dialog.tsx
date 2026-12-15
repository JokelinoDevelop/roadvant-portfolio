import { useGuardedClose } from "@/components/app/use-guarded-close";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import type { CustomerLocation } from "../../customers.types";
import type { CustomerLocationFieldsValues } from "../shared/customer-location-fields-schema";
import { CustomerLocationForm } from "../shared/customer-location-form";
import { useCreateCustomerLocation } from "./create-customer-location.mutation";

type CreateCustomerLocationDialogProps = {
  organizationId: string;
  customerId: string;
  /** Empty fields from the customer page, or a typed stop address. */
  defaultValues: CustomerLocationFieldsValues;
  /** The draft came from a stop, so it may be saved without edits. */
  prefilled: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated?: (location: CustomerLocation) => void;
};

export function CreateCustomerLocationDialog({
  organizationId,
  customerId,
  defaultValues,
  prefilled,
  open,
  onOpenChange,
  onCreated,
}: CreateCustomerLocationDialogProps) {
  const { onPendingChange, requestClose } = useGuardedClose();
  const mutation = useCreateCustomerLocation(organizationId, customerId);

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
          <DialogTitle>Add place</DialogTitle>
          <DialogDescription className="sr-only">
            Save one of this customer&apos;s docks or warehouses to plan stops
            from.
          </DialogDescription>
        </DialogHeader>
        <CustomerLocationForm
          organizationId={organizationId}
          section="address"
          allowUnchanged={prefilled}
          defaultValues={defaultValues}
          pending={mutation.isPending}
          submitLabel="Save place"
          onSubmit={async (body) => {
            onPendingChange(true);

            try {
              const location = await mutation.mutateAsync(body);
              onCreated?.(location);
              onOpenChange(false);
            } catch {
              /* The mutation reports the error; retain the draft. */
            } finally {
              onPendingChange(false);
            }
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
