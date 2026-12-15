import { useGuardedClose } from "@/components/app/use-guarded-close";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import type { Carrier } from "../../carriers.types";
import { emptyCarrierDriverFields } from "../shared/carrier-driver-fields-schema";
import { CarrierDriverForm } from "../shared/carrier-driver-form";
import { useCreateCarrierDriver } from "./create-carrier-driver.mutation";

type CreateCarrierDriverDialogProps = {
  organizationId: string;
  carrier: Pick<Carrier, "id" | "name">;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function CreateCarrierDriverDialog({
  organizationId,
  carrier,
  open,
  onOpenChange,
}: CreateCarrierDriverDialogProps) {
  const { onPendingChange, requestClose } = useGuardedClose();
  const mutation = useCreateCarrierDriver(organizationId);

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
          <DialogTitle>Add driver</DialogTitle>
          <DialogDescription>
            Save one of {carrier.name}&apos;s drivers so they can be picked when
            sending a driver request.
          </DialogDescription>
        </DialogHeader>
        <CarrierDriverForm
          defaultValues={emptyCarrierDriverFields}
          pending={mutation.isPending}
          submitLabel="Add driver"
          onSubmit={async (body) => {
            onPendingChange(true);

            try {
              await mutation.mutateAsync({ carrierId: carrier.id, body });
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
