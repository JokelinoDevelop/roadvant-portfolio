import { useGuardedClose } from "@/components/app/use-guarded-close";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import type { CarrierDriver } from "../../carriers.types";
import { CarrierDriverForm } from "../shared/carrier-driver-form";
import { useEditCarrierDriver } from "./edit-carrier-driver.mutation";

type EditCarrierDriverDialogProps = {
  organizationId: string;
  driver: CarrierDriver;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function EditCarrierDriverDialog({
  organizationId,
  driver,
  open,
  onOpenChange,
}: EditCarrierDriverDialogProps) {
  const { onPendingChange, requestClose } = useGuardedClose();
  const mutation = useEditCarrierDriver(organizationId, driver.carrierId);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next || requestClose() === "closed") {
          onOpenChange(next);
        }
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Edit driver</DialogTitle>
          <DialogDescription>
            Changes apply to future driver requests, not ones already sent.
          </DialogDescription>
        </DialogHeader>
        <CarrierDriverForm
          defaultValues={{
            name: driver.name,
            email: driver.email,
            phone: driver.phone ?? "",
          }}
          pending={mutation.isPending}
          submitLabel="Save driver"
          onSubmit={async (body) => {
            onPendingChange(true);

            try {
              await mutation.mutateAsync({ driverId: driver.id, body });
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
