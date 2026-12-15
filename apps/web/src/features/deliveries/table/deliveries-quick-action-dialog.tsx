import { useQuery } from "@tanstack/react-query";

import { deliveriesQueries } from "../deliveries.queries";
import { SendDriverRequestDialog } from "../driver-request/send-driver-request-dialog";
import { StopProgressDialog } from "../stops/progress/stop-progress-dialog";
import { sortAndNumberStopsByPosition } from "../stops/stop-format";

export type ActiveQuickAction = {
  action: "send_request" | "record_arrival" | "record_departure";
  deliveryId: string;
  stopId: string | null;
};

type DeliveriesQuickActionDialogProps = {
  organizationId: string;
  quickAction: ActiveQuickAction;
  open: boolean;
  onClose: () => void;
  onClosed: () => void;
};

/**
 * Opens the delivery page's own dialog for a row action, on the delivery's
 * detail (usually warm from the hover prefetch), so a quick action behaves
 * exactly like the same action on the page.
 */
export function DeliveriesQuickActionDialog({
  organizationId,
  quickAction,
  open,
  onClose,
  onClosed,
}: DeliveriesQuickActionDialogProps) {
  const { data: delivery } = useQuery(
    deliveriesQueries.detail(organizationId, quickAction.deliveryId)
  );

  if (!delivery) {
    return null;
  }

  if (quickAction.action === "send_request") {
    return (
      <SendDriverRequestDialog
        delivery={delivery}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            onClose();
          }
        }}
        onOpenChangeComplete={(isOpen) => {
          if (!isOpen) {
            onClosed();
          }
        }}
        open={open}
      />
    );
  }

  const numbered = sortAndNumberStopsByPosition(delivery.stops).find(
    ({ stop }) => stop.id === quickAction.stopId
  );

  return (
    <StopProgressDialog
      delivery={delivery}
      number={numbered?.number}
      onClose={onClose}
      onClosed={onClosed}
      open={open}
      stop={numbered?.stop}
      stopId={quickAction.stopId ?? ""}
      type={quickAction.action === "record_arrival" ? "arrival" : "departure"}
    />
  );
}
