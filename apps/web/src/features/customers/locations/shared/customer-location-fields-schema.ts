import { z } from "zod";

import {
  arrivalAreaFormFields,
  checkArrivalArea,
  arrivalAreaFormValues,
  arrivalAreaFromForm,
} from "@/components/form/arrival-area/arrival-area-form";
import { isValidStopTimeZone } from "@/features/deliveries/stops/stop-time";

import type { CustomerLocation } from "../../customers.types";

const optionalText = (max: number) => z.string().trim().max(max);

/**
 * A customer facility. The address, zone and instructions fill a stop when
 * the location is picked, so the limits match a stop's.
 */
export const customerLocationFieldsSchema = z
  .object({
    name: z.string().trim().min(1, "Name the location, e.g. Main DC").max(200),
    street: z.string().trim().min(1, "Enter the street address").max(300),
    city: z.string().trim().min(1, "Enter the city").max(100),
    region: optionalText(100),
    postalCode: optionalText(30),
    country: z.string().trim().min(1, "Enter the country").max(100),
    timeZone: z
      .string()
      .trim()
      .refine(isValidStopTimeZone, "Choose the location's time zone"),
    receivingHours: optionalText(500),
    dockNotes: optionalText(2000),
    defaultInstructions: optionalText(2000),
    ...arrivalAreaFormFields,
  })
  .superRefine(checkArrivalArea)
  .transform(({ arrivalKind, arrivalRadius, arrivalOutline, ...fields }) => ({
    ...fields,
    arrivalArea: arrivalAreaFromForm({
      arrivalKind,
      arrivalRadius,
      arrivalOutline,
    }),
  }));

/** What the form edits; blank optional text clears the field on the API. */
export type CustomerLocationFieldsValues = z.input<
  typeof customerLocationFieldsSchema
>;

export type CustomerLocationFieldsPayload = z.output<
  typeof customerLocationFieldsSchema
>;

export function emptyCustomerLocationFields(
  timeZone: string
): CustomerLocationFieldsValues {
  return {
    name: "",
    street: "",
    city: "",
    region: "",
    postalCode: "",
    country: "",
    timeZone,
    receivingHours: "",
    dockNotes: "",
    defaultInstructions: "",
    ...arrivalAreaFormValues(null),
  };
}

export function customerLocationFieldsFrom(
  location: CustomerLocation
): CustomerLocationFieldsValues {
  return {
    name: location.name,
    street: location.street,
    city: location.city,
    region: location.region ?? "",
    postalCode: location.postalCode ?? "",
    country: location.country,
    timeZone: location.timeZone,
    receivingHours: location.receivingHours ?? "",
    dockNotes: location.dockNotes ?? "",
    defaultInstructions: location.defaultInstructions ?? "",
    ...arrivalAreaFormValues(location.arrivalArea),
  };
}
