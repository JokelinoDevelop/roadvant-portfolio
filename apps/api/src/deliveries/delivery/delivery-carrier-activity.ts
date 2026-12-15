import { randomUUID } from "node:crypto";

import type {
  Delivery,
  DeliveryActivityEventInsert,
} from "@/core/database/schemas";

type CarrierFields = Pick<
  Delivery,
  "id" | "carrierId" | "carrierRateCents" | "truckNumber" | "trailerNumber"
>;

type CarrierChangeContext = {
  actorId: string;
  changedBy: "broker" | "driver";
  occurredAt: Date;
  /** Current names of the carriers involved, by id. */
  carrierNames: ReadonlyMap<string, string>;
};

/**
 * The activity events for a delivery's carrier, carrier rate and truck or
 * trailer changes, comparing the row before and after one write. Unchanged
 * fields produce no event.
 */
export function carrierChangeActivities(
  before: CarrierFields,
  after: CarrierFields,
  context: CarrierChangeContext
): DeliveryActivityEventInsert[] {
  const events: DeliveryActivityEventInsert[] = [];

  const event = (details: DeliveryActivityEventInsert["details"]) => ({
    id: `${details.kind}:${after.id}:${randomUUID()}`,
    deliveryId: after.id,
    occurredAt: context.occurredAt,
    actorId: context.actorId,
    details,
  });

  const nameOf = (carrierId: string | null) =>
    carrierId === null ? null : (context.carrierNames.get(carrierId) ?? null);

  if (before.carrierId !== after.carrierId) {
    events.push(
      event({
        kind: "carrier",
        carrierId: after.carrierId,
        carrierName: nameOf(after.carrierId),
        previousCarrierId: before.carrierId,
        previousCarrierName: nameOf(before.carrierId),
      })
    );
  }

  if (before.carrierRateCents !== after.carrierRateCents) {
    events.push(
      event({
        kind: "carrier_rate",
        rateCents: after.carrierRateCents,
        previousRateCents: before.carrierRateCents,
      })
    );
  }

  if (
    before.truckNumber !== after.truckNumber ||
    before.trailerNumber !== after.trailerNumber
  ) {
    events.push(
      event({
        kind: "equipment_numbers",
        truckNumber: after.truckNumber,
        trailerNumber: after.trailerNumber,
        previousTruckNumber: before.truckNumber,
        previousTrailerNumber: before.trailerNumber,
        changedBy: context.changedBy,
      })
    );
  }

  return events;
}

/** A delivery with no carrier fields set, the baseline for a newly created one. */
export function withoutCarrierFields(deliveryId: string): CarrierFields {
  return {
    id: deliveryId,
    carrierId: null,
    carrierRateCents: null,
    truckNumber: null,
    trailerNumber: null,
  };
}
