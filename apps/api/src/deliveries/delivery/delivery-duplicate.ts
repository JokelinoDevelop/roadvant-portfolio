import type {
  Delivery,
  DeliveryInsert,
  DeliveryStop,
  DeliveryStopInsert,
} from "@/core/database/schemas";

/**
 * What a duplicate copies from its source: the customer, non-unique
 * references, notes, rate and load details. Everything the source has lived
 * through (status, lifecycle stamps, routing results) starts fresh, and the
 * load number, unique per organization, is the caller's.
 */
export function duplicateDeliveryValues(
  source: Delivery,
  target: { loadNumber: string; createdBy: string }
): DeliveryInsert {
  return {
    organizationId: source.organizationId,
    customerId: source.customerId,
    loadNumber: target.loadNumber,
    customerReference: source.customerReference,
    carrierReference: source.carrierReference,
    notes: source.notes,
    rateCents: source.rateCents,
    equipmentType: source.equipmentType,
    trailerLengthFt: source.trailerLengthFt,
    weightLb: source.weightLb,
    palletCount: source.palletCount,
    createdBy: target.createdBy,
  };
}

/**
 * The source's current stops as a fresh plan: places, coordinates, arrival
 * areas and instructions in the same order. Appointment windows belong to the old
 * load's dates and progress to its trip, so both start empty. A stop keeps
 * the customer location it was planned from only while that location can
 * still be picked.
 */
export function duplicateStopValues(
  sourceStops: readonly DeliveryStop[],
  deliveryId: string,
  pickableLocationIds: ReadonlySet<string>
): DeliveryStopInsert[] {
  return sourceStops
    .toSorted((first, second) => first.position - second.position)
    .map((stop, position) => ({
      deliveryId,
      position,
      type: stop.type,
      locationName: stop.locationName,
      street: stop.street,
      city: stop.city,
      region: stop.region,
      postalCode: stop.postalCode,
      country: stop.country,
      timeZone: stop.timeZone,
      instructions: stop.instructions,
      customerLocationId:
        stop.customerLocationId &&
        pickableLocationIds.has(stop.customerLocationId)
          ? stop.customerLocationId
          : null,
      latitude: stop.latitude,
      longitude: stop.longitude,
      geocodeStatus: stop.geocodeStatus,
      arrivalRadiusMeters: stop.arrivalRadiusMeters,
      arrivalOutline: stop.arrivalOutline,
    }));
}
