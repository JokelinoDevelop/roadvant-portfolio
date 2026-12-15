import { formatMoney } from "@/lib/money";

import type { DeliveryActivityEvent } from "../deliveries.types";

const accessorialLabels = {
  calculated: "calculated",
  recalculated: "recalculated",
  removed: "removed",
  reported: "reported by the driver",
  approved: "approved",
  waived: "waived",
  adjusted: "adjusted",
  billed: "marked billed",
  paid: "marked paid",
} satisfies Record<
  Extract<DeliveryActivityEvent, { kind: "accessorial" }>["action"],
  string
>;

type AccessorialEventDetailsProps = {
  event: Extract<DeliveryActivityEvent, { kind: "accessorial" }>;
};

export function AccessorialEventDetails({
  event,
}: AccessorialEventDetailsProps) {
  const kind = event.accessorialKind === "detention" ? "detention" : "lumper";

  // Charges owed to the carrier read apart from the ones billed to the customer.
  const charge =
    event.party === "payable"
      ? `Carrier ${kind}`
      : `${kind.charAt(0).toUpperCase()}${kind.slice(1)}`;

  return (
    <>
      <p className="text-foreground font-medium">
        {charge} {accessorialLabels[event.action]}
      </p>
      <p>
        {event.stopLabel}
        {event.action === "removed"
          ? null
          : ` · ${formatMoney(event.amountCents, event.currency)}`}
      </p>
      {event.note ? <p className="text-xs">{event.note}</p> : null}
    </>
  );
}
