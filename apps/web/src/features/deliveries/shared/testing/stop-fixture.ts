import type { DeliveryStop } from "../../deliveries.types";

/** A stop at `position` in Denver time; the first is the pickup. */
export function createStopFixture(
  position: number,
  overrides: Partial<DeliveryStop> = {}
): DeliveryStop {
  return {
    id: `stop-${position}`,
    position,
    type: position === 0 ? "pickup" : "dropoff",
    locationName: `Stop ${position + 1}`,
    street: null,
    city: null,
    region: null,
    postalCode: null,
    country: null,
    timeZone: "America/Denver",
    appointmentStart: null,
    appointmentEnd: null,
    instructions: null,
    customerLocationId: null,
    coordinates: null,
    arrivalArea: null,
    arrivedAt: null,
    departedAt: null,
    arrivalSource: null,
    departureSource: null,
    arrivalFarFromStopAt: null,
    visitedOutOfOrderAt: null,
    legDistanceMeters: null,
    ...overrides,
  };
}
