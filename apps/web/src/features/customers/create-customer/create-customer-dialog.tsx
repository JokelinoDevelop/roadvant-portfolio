import type { ReactElement } from "react";
import { useState } from "react";

import { useGuardedClose } from "@/components/app/use-guarded-close";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

import type { Customer } from "../customers.types";
import { CreateCustomerForm } from "./create-customer-form";

type CreateCustomerDialogProps = {
  organizationId: string;
  onCreated?: (customer: Customer) => void;
} & (
  | { trigger?: ReactElement; open?: never; onOpenChange?: never }
  /** Opened from elsewhere, such as the customer picker's footer. */
  | { trigger?: never; open: boolean; onOpenChange: (open: boolean) => void }
);

export function CreateCustomerDialog({
  organizationId,
  onCreated,
  trigger,
  open: controlledOpen,
  onOpenChange,
}: CreateCustomerDialogProps) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const controlled = controlledOpen !== undefined;
  const open = controlled ? controlledOpen : uncontrolledOpen;
  const setOpen = onOpenChange ?? setUncontrolledOpen;

  const { onPendingChange: handlePendingChange, requestClose } =
    useGuardedClose();

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next || requestClose() === "closed") {
          setOpen(next);
        }
      }}
    >
      {controlled ? null : (
        <DialogTrigger
          render={trigger ?? <Button type="button">Add customer</Button>}
        />
      )}
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Add customer</DialogTitle>
          <DialogDescription className="sr-only">
            Add a business you haul for.
          </DialogDescription>
        </DialogHeader>
        <CreateCustomerForm
          organizationId={organizationId}
          onPendingChange={handlePendingChange}
          onCreated={(customer) => {
            setOpen(false);
            onCreated?.(customer);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
