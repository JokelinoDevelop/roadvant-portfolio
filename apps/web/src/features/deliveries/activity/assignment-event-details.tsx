import { formatMoney } from "@/lib/money";

import type { DeliveryActivityEvent } from "../deliveries.types";

type AssignmentEvent = Extract<
  DeliveryActivityEvent,
  { kind: "carrier" | "carrier_rate" | "equipment_numbers" }
>;

type AssignmentEventDetailsProps = { event: AssignmentEvent };

/** Who moves the load: its carrier, what the carrier is paid, and the truck and trailer. */
export function AssignmentEventDetails({ event }: AssignmentEventDetailsProps) {
  if (event.kind === "carrier") {
    return <CarrierEventDetails event={event} />;
  }

  if (event.kind === "carrier_rate") {
    return (
      <>
        <p className="text-foreground font-medium">
          {event.rateCents === null
            ? "Carrier rate removed"
            : "Carrier rate set"}
        </p>
        <p>
          {describeChange(
            event.previousRateCents === null
              ? null
              : formatMoney(event.previousRateCents, "USD"),
            event.rateCents === null
              ? null
              : formatMoney(event.rateCents, "USD")
          )}
        </p>
      </>
    );
  }

  return (
    <>
      <p className="text-foreground font-medium">
        Equipment numbers updated
        {event.changedBy === "driver" ? " by the driver" : null}
      </p>
      {event.truckNumber === event.previousTruckNumber ? null : (
        <p>
          Truck: {describeChange(event.previousTruckNumber, event.truckNumber)}
        </p>
      )}
      {event.trailerNumber === event.previousTrailerNumber ? null : (
        <p>
          Trailer:{" "}
          {describeChange(event.previousTrailerNumber, event.trailerNumber)}
        </p>
      )}
    </>
  );
}

type CarrierEventDetailsProps = {
  event: Extract<DeliveryActivityEvent, { kind: "carrier" }>;
};

function CarrierEventDetails({ event }: CarrierEventDetailsProps) {
  // Names are snapshots, so a carrier renamed later still reads as it was.
  const assignedCarrier = event.carrierName ?? "a carrier";
  const previous = event.previousCarrierName ?? "a carrier";

  if (event.carrierId === null) {
    return (
      <>
        <p className="text-foreground font-medium">Carrier removed</p>
        <p>{previous}</p>
      </>
    );
  }

  return event.previousCarrierId === null ? (
    <>
      <p className="text-foreground font-medium">Carrier assigned</p>
      <p>{assignedCarrier}</p>
    </>
  ) : (
    <>
      <p className="text-foreground font-medium">Carrier changed</p>
      <p>
        {previous} → {assignedCarrier}
      </p>
    </>
  );
}

/** "A → B", "Set to B" or "Cleared (was A)". */
function describeChange(previous: string | null, next: string | null) {
  if (next === null) {
    return previous === null ? "Not set" : `Cleared (was ${previous})`;
  }

  return previous === null ? `Set to ${next}` : `${previous} → ${next}`;
}
