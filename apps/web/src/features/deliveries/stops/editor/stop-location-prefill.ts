import { arrivalAreaFormValues } from "@/components/form/arrival-area/arrival-area-form";
import type { CustomerLocation } from "@/features/customers/customers.types";
import type { CustomerLocationFieldsValues } from "@/features/customers/locations/shared/customer-location-fields-schema";

import type { StopFormValues } from "./stop-form.options";

/** The stop fields a picked location writes. */
export const STOP_LOCATION_FIELDS = [
  "customerLocationId",
  "locationName",
  "street",
  "city",
  "region",
  "postalCode",
  "country",
  "timeZone",
  "instructions",
] as const;

type StopLocationValues = Pick<
  StopFormValues,
  (typeof STOP_LOCATION_FIELDS)[number]
>;

/**
 * The stop fields a picked customer location fills. The stop keeps its own
 * copy, so later edits to the location never change it. Instructions are
 * replaced only when the location has defaults, so typed notes survive.
 */
export function stopValuesFromLocation(
  location: CustomerLocation,
  current: Pick<StopFormValues, "instructions">
): StopLocationValues {
  return {
    customerLocationId: location.id,
    locationName: location.name,
    street: location.street,
    city: location.city,
    region: location.region ?? "",
    postalCode: location.postalCode ?? "",
    country: location.country,
    timeZone: location.timeZone,
    instructions: location.defaultInstructions ?? current.instructions,
  };
}

/** A picked location's arrival area, which the stop copies like the address. */
export function arrivalAreaValuesFromLocation(location: CustomerLocation) {
  return arrivalAreaFormValues(location.arrivalArea);
}

/**
 * A typed stop address as a new customer location, or null while the
 * address is too incomplete to save (a location needs street, city, country
 * and a zone).
 */
export function locationDraftFromStop(
  values: StopFormValues,
  fallbackTimeZone: string
): CustomerLocationFieldsValues | null {
  const street = values.street.trim();
  const city = values.city.trim();
  const country = values.country.trim();

  if (!street || !city || !country) {
    return null;
  }

  return {
    name: values.locationName.trim() || street,
    street,
    city,
    region: values.region.trim(),
    postalCode: values.postalCode.trim(),
    country,
    timeZone: values.timeZone.trim() || fallbackTimeZone,
    receivingHours: "",
    dockNotes: "",
    defaultInstructions: values.instructions.trim(),
    arrivalKind: "circle",
    arrivalRadius: "",
    arrivalOutline: null,
  };
}
