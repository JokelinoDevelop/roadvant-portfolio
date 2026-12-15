import { createZodDto } from "nestjs-zod";
import { z } from "zod";

import { optionalText } from "@/common/schemas/optional-text.schema";

import {
  carrierDetentionFreeMinutes,
  carrierDetentionRateCents,
  carrierNumber,
  optionalEmail,
} from "./carrier-fields";

export const createCarrierSchema = z.strictObject({
  name: z.string().trim().min(1).max(200),
  mcNumber: carrierNumber("MC"),
  dotNumber: carrierNumber("DOT"),
  contactName: optionalText(200),
  contactEmail: optionalEmail,
  contactPhone: optionalText(100),
  dispatchEmail: optionalEmail,
  notes: optionalText(5000),
  detentionFreeMinutes: carrierDetentionFreeMinutes,
  detentionRateCents: carrierDetentionRateCents,
});

export class CreateCarrierDto extends createZodDto(createCarrierSchema) {}

export type CreateCarrierInput = z.infer<typeof createCarrierSchema>;

/** Status and archive state change through their own actions, not PATCH. */
export const updateCarrierSchema = z
  .strictObject({
    name: z.string().trim().min(1).max(200).optional(),
    mcNumber: carrierNumber("MC"),
    dotNumber: carrierNumber("DOT"),
    contactName: optionalText(200),
    contactEmail: optionalEmail,
    contactPhone: optionalText(100),
    dispatchEmail: optionalEmail,
    notes: optionalText(5000),
    detentionFreeMinutes: carrierDetentionFreeMinutes,
    detentionRateCents: carrierDetentionRateCents,
  })
  .refine(
    (value) => Object.values(value).some((field) => field !== undefined),
    "At least one carrier field must be provided"
  );

export class UpdateCarrierDto extends createZodDto(updateCarrierSchema) {}

export type UpdateCarrierInput = z.infer<typeof updateCarrierSchema>;
