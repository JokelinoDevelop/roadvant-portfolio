import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

import type { Accessorial } from "../accessorials.queries";
import { AdjustAccessorialForm } from "./adjust-accessorial-form";

type AdjustAccessorialDialogProps = {
  accessorial: Accessorial;
  deliveryId: string;
  organizationId: string;
  disabled: boolean;
};

export function AdjustAccessorialDialog({
  accessorial,
  deliveryId,
  organizationId,
  disabled,
}: AdjustAccessorialDialogProps) {
  const [open, setOpen] = useState(false);

  const charge =
    accessorial.kind === "detention" ? "detention" : "lumper charge";

  return (
    <Dialog onOpenChange={setOpen} open={open}>
      <DialogTrigger
        render={
          <Button disabled={disabled} size="sm" variant="ghost">
            Adjust
          </Button>
        }
      />
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Adjust {charge}</DialogTitle>
          <DialogDescription>
            Adjusted charges are no longer recalculated from the stop times.
          </DialogDescription>
        </DialogHeader>
        <AdjustAccessorialForm
          accessorial={accessorial}
          deliveryId={deliveryId}
          onSuccess={() => setOpen(false)}
          organizationId={organizationId}
        />
      </DialogContent>
    </Dialog>
  );
}
