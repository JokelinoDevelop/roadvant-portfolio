import type { CreateStopDto, UpdateStopDto } from "@roadvant/api-client";
import type { GeofenceShape } from "@roadvant/shared/geofence";

import { arrivalAreaFromForm } from "@/components/form/arrival-area/arrival-area-form";

import { stopLocalDateTimeToUtcTimestamp } from "../stop-time";
import type { StopFormValues } from "./stop-form.options";

/** The editable free-text fields, in the order the form presents them. */
const stopTextFields = [
  "locationName",
  "street",
  "city",
  "region",
  "postalCode",
  "country",
  "instructions",
] as const;

const APPOINTMENT_FIELDS = ["appointmentStart", "appointmentEnd"] as const;

/** Shapes are small JSON values; compare them by content. */
function isEqual(left: GeofenceShape | null, right: GeofenceShape | null) {
  return JSON.stringify(left) === JSON.stringify(right);
}

function trimTextOrNull(value: string): string | null {
  return value.trim() || null;
}

/** Normalizes form text and converts local appointment times to UTC. */
export function stopFormValuesToCreateStopPayload(
  values: StopFormValues
): CreateStopDto {
  const payload: CreateStopDto = { type: values.type };

  for (const key of stopTextFields) {
    payload[key] = trimTextOrNull(values[key]);
  }

  // A stop with no appointment still needs a zone: the API stores one, and the
  // list view renders appointment times in it.
  const timeZone = values.timeZone.trim();
  payload.timeZone = timeZone || "UTC";

  for (const key of APPOINTMENT_FIELDS) {
    payload[key] = values[key]
      ? stopLocalDateTimeToUtcTimestamp(values[key], payload.timeZone)
      : null;
  }

  payload.customerLocationId = values.customerLocationId || null;

  // Left at the default, a picked location's own area is copied by the API.
  const arrivalArea = arrivalAreaFromForm(values);

  if (arrivalArea) {
    payload.arrivalArea = arrivalArea;
  }

  return payload;
}

/** Sends only changed fields; returns null when nothing changed. */
export function buildChangedStopFieldsPatch(
  values: StopFormValues,
  initialValues: StopFormValues
): UpdateStopDto | null {
  const patch: UpdateStopDto = {};

  if (values.type !== initialValues.type) {
    patch.type = values.type;
  }

  for (const key of stopTextFields) {
    const next = trimTextOrNull(values[key]);
    const previous = trimTextOrNull(initialValues[key]);

    if (next !== previous) {
      patch[key] = next;
    }
  }

  if (values.customerLocationId !== initialValues.customerLocationId) {
    patch.customerLocationId = values.customerLocationId || null;
  }

  const arrivalArea = arrivalAreaFromForm(values);

  if (!isEqual(arrivalArea, arrivalAreaFromForm(initialValues))) {
    patch.arrivalArea = arrivalArea;
  }

  const zoneChanged = values.timeZone.trim() !== initialValues.timeZone.trim();

  if (zoneChanged) {
    patch.timeZone = values.timeZone.trim();
  }

  // Reconvert populated times when the zone changes; preserve unchanged instants.
  for (const key of APPOINTMENT_FIELDS) {
    if (values[key] !== initialValues[key] || (zoneChanged && values[key])) {
      patch[key] = values[key]
        ? stopLocalDateTimeToUtcTimestamp(values[key], values.timeZone.trim())
        : null;
    }
  }

  return Object.keys(patch).length ? patch : null;
}
