import { MAX_EQUIPMENT_NUMBER_LENGTH } from "@roadvant/shared/carriers";
import { createZodDto } from "nestjs-zod";
import { z } from "zod";

import { optionalText } from "@/common/schemas/optional-text.schema";

/** Lowercased so one person has one entry per organization. */
const rosterDriverEmail = z
  .string()
  .trim()
  .toLowerCase()
  .max(320)
  .pipe(z.email());

const equipmentNumber = optionalText(MAX_EQUIPMENT_NUMBER_LENGTH);

/** Until when the driver is off duty; null puts them back on duty. */
const offDutyUntil = z.iso
  .datetime({ offset: true })
  .transform((value) => new Date(value))
  .nullable()
  .optional();

const requiredAddressText = (max: number) => z.string().trim().min(1).max(max);

/**
 * Where the driver is based. City, region and country are required; field
 * limits match a customer location's. Null removes it.
 */
const homeBaseSchema = z.strictObject({
  street: optionalText(300).transform((value) => value ?? null),
  city: requiredAddressText(100),
  region: requiredAddressText(100),
  postalCode: optionalText(30).transform((value) => value ?? null),
  country: requiredAddressText(100),
});

export const createRosterDriverSchema = z.strictObject({
  name: z.string().trim().min(1).max(200),
  email: rosterDriverEmail,
  phone: optionalText(100),
  truckNumber: equipmentNumber,
  trailerNumber: equipmentNumber,
  notes: optionalText(5000),
  homeBase: homeBaseSchema.nullable().optional(),
  offDutyUntil,
});

export class CreateRosterDriverDto extends createZodDto(
  createRosterDriverSchema
) {}

export type CreateRosterDriverInput = z.infer<typeof createRosterDriverSchema>;

/** Archive state changes through its own actions, not PATCH. */
export const updateRosterDriverSchema = z
  .strictObject({
    name: z.string().trim().min(1).max(200).optional(),
    email: rosterDriverEmail.optional(),
    phone: optionalText(100),
    truckNumber: equipmentNumber,
    trailerNumber: equipmentNumber,
    notes: optionalText(5000),
    homeBase: homeBaseSchema.nullable().optional(),
    offDutyUntil,
  })
  .refine(
    (value) => Object.values(value).some((field) => field !== undefined),
    "At least one driver field must be provided"
  );

export class UpdateRosterDriverDto extends createZodDto(
  updateRosterDriverSchema
) {}

export type UpdateRosterDriverInput = z.infer<typeof updateRosterDriverSchema>;
