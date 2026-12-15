import { useGuardedClose } from "@/components/app/use-guarded-close";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import type { DeliveryDetail } from "../deliveries.types";
import { stopPlace } from "../detail/load-format";
import { SendDriverRequestForm } from "./send-driver-request-form";

type SendDriverRequestDialogProps = {
  delivery: DeliveryDetail;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Runs once the close animation ends, for callers holding a payload. */
  onOpenChangeComplete?: (open: boolean) => void;
};

/**
 * Puts a driver on the load: one of the organization's own outright, or
 * anyone else by a request they have to accept.
 */
export function SendDriverRequestDialog({
  delivery,
  open,
  onOpenChange,
  onOpenChangeComplete,
}: SendDriverRequestDialogProps) {
  const { onPendingChange, requestClose } = useGuardedClose();

  return (
    <Dialog
      onOpenChange={(nextOpen) => {
        if (nextOpen || requestClose() === "closed") {
          onOpenChange(nextOpen);
        }
      }}
      onOpenChangeComplete={onOpenChangeComplete}
      open={open}
    >
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {delivery.currentRequest ? "Change driver" : "Assign driver"}
          </DialogTitle>
          <DialogDescription>
            <span className="text-foreground font-medium">
              {loadSummary(delivery)}
            </span>
            {delivery.currentRequest ? (
              <>
                <br />
                This takes the load off whoever has it now.
              </>
            ) : null}
          </DialogDescription>
        </DialogHeader>
        <SendDriverRequestForm
          delivery={delivery}
          onPendingChange={onPendingChange}
          onSent={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}

/**
 * "CRF-10621 · Houston, Texas → Oklahoma City, Oklahoma": the load the
 * request is for, since the dialog opens over a list of many.
 */
function loadSummary(delivery: DeliveryDetail) {
  const ordered = delivery.stops.toSorted(
    (first, second) => first.position - second.position
  );

  const [origin] = ordered;
  const destination = ordered.length > 1 ? ordered.at(-1) : undefined;

  const lane = [
    origin ? stopPlace(origin, 1) : null,
    destination ? stopPlace(destination, ordered.length) : null,
  ]
    .filter(Boolean)
    .join(" → ");

  return lane ? `${delivery.loadNumber} · ${lane}` : delivery.loadNumber;
}
