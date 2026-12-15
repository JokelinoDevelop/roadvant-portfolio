import type { StopPlanItem } from "./dto/stop-plan.dto";

/** Maps validated stop input to complete database values for writes and comparisons. */
export function normalizeStopPlanItem(stop: StopPlanItem) {
  return {
    type: stop.type,
    locationName: stop.locationName ?? null,
    street: stop.street ?? null,
    city: stop.city ?? null,
    region: stop.region ?? null,
    postalCode: stop.postalCode ?? null,
    country: stop.country ?? null,
    timeZone: stop.timeZone ?? "UTC",
    appointmentStart: stop.appointmentStart
      ? new Date(stop.appointmentStart)
      : null,
    appointmentEnd: stop.appointmentEnd ? new Date(stop.appointmentEnd) : null,
    instructions: stop.instructions ?? null,
    customerLocationId: stop.customerLocationId ?? null,
  };
}
