import { hasAppointment } from "../stops/appointment/stop-window";
import { REQUIRED_WHILE_REQUESTED } from "../stops/editor/stop-form.options";
import type {
  CreateDeliveryValues,
  PlannedStop,
} from "./create-delivery-form.options";

/** What a stop still needs before the load can be created. */
export type StopGap = {
  place: boolean;
  appointment: boolean;
};

export type DeliveryReadiness = {
  customer: boolean;
  /** Aligned with the form's stops: what each is missing, or null when it is complete. */
  stopGaps: (StopGap | null)[];
  ready: boolean;
};

/**
 * A place a driver request can use: the name and postal address it needs
 * (as the API's readiness rule asks) and a zone for its appointment.
 */
export function hasCompletePlace(stop: PlannedStop) {
  return (
    REQUIRED_WHILE_REQUESTED.every((key) => stop[key].trim() !== "") &&
    stop.timeZone.trim() !== ""
  );
}

/** Whether anything about the place was filled in, complete or not. */
export function hasAnyPlace(stop: PlannedStop) {
  return Boolean(
    stop.locationName.trim() || stop.street.trim() || stop.city.trim()
  );
}

/**
 * Whether the load can be created: a customer, and every stop placed and
 * scheduled, so it can go to a driver as it stands. Who moves it and the
 * money are optional; they can be added on the load's page.
 */
export function deliveryReadiness(
  values: CreateDeliveryValues
): DeliveryReadiness {
  const customer = values.customerId !== "";

  const stopGaps = values.stops.map((stop) => {
    const place = !hasCompletePlace(stop);
    const appointment = !hasAppointment(stop);

    return place || appointment ? { place, appointment } : null;
  });

  return {
    customer,
    stopGaps,
    ready: customer && stopGaps.every((gap) => gap === null),
  };
}
