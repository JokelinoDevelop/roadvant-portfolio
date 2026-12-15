import { normalizeCarrierNumber } from "@roadvant/shared/carriers";
import { z } from "zod";

import {
  freeMinutesInputSchema,
  hourlyRateInputSchema,
} from "@/lib/schemas/detention-inputs";

const optionalEmail = z
  .union([z.literal(""), z.email()])
  .transform((value) => value.trim());

/** Typed as people write it ("MC-012345"); the API stores the digits. */
function carrierNumberInput(label: "MC" | "DOT") {
  return z
    .string()
    .trim()
    .max(30)
    .refine(
      (value) => normalizeCarrierNumber(value) !== undefined,
      `Enter the ${label} number's digits, e.g. ${label}-123456.`
    );
}

/**
 * The carrier profile form. Blank text clears a field on the API, so the
 * payload keeps empty strings rather than omitting them.
 */
export const carrierFieldsSchema = z
  .object({
    name: z.string().trim().min(1, "Enter the carrier's name").max(200),
    mcNumber: carrierNumberInput("MC"),
    dotNumber: carrierNumberInput("DOT"),
    contactName: z.string().trim().max(200),
    contactEmail: optionalEmail,
    contactPhone: z.string().trim().max(100),
    dispatchEmail: optionalEmail,
    notes: z.string().trim().max(5000),
    /** Empty mirrors the free time the customer gets. */
    detentionFreeMinutes: freeMinutesInputSchema,
    /** Empty mirrors the hourly rate the customer is charged. */
    detentionRate: hourlyRateInputSchema,
  })
  .transform(({ detentionRate, ...fields }) => ({
    ...fields,
    detentionRateCents: detentionRate,
  }));

/** What the form edits: every field as typed. */
export type CarrierFieldsValues = z.input<typeof carrierFieldsSchema>;

/** What the API receives. */
export type CarrierFieldsPayload = z.output<typeof carrierFieldsSchema>;

export const emptyCarrierFields: CarrierFieldsValues = {
  name: "",
  mcNumber: "",
  dotNumber: "",
  contactName: "",
  contactEmail: "",
  contactPhone: "",
  dispatchEmail: "",
  notes: "",
  detentionFreeMinutes: "",
  detentionRate: "",
};
