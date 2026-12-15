import { createZodDto } from "nestjs-zod";
import { z } from "zod";

import { isoDateTimeSchema } from "@/common/schemas/date.schema";
import { optionalText } from "@/common/schemas/optional-text.schema";

/** Lowercased so one person has one entry per carrier. */
const driverEmail = z.string().trim().toLowerCase().max(320).pipe(z.email());

export const createCarrierDriverSchema = z.strictObject({
  name: z.string().trim().min(1).max(200),
  email: driverEmail,
  phone: optionalText(100),
});

export class CreateCarrierDriverDto extends createZodDto(
  createCarrierDriverSchema
) {}

export type CreateCarrierDriverInput = z.infer<
  typeof createCarrierDriverSchema
>;

export const updateCarrierDriverSchema = z
  .strictObject({
    name: z.string().trim().min(1).max(200).optional(),
    email: driverEmail.optional(),
    phone: optionalText(100),
  })
  .refine(
    (value) => Object.values(value).some((field) => field !== undefined),
    "At least one driver field must be provided"
  );

export class UpdateCarrierDriverDto extends createZodDto(
  updateCarrierDriverSchema
) {}

export type UpdateCarrierDriverInput = z.infer<
  typeof updateCarrierDriverSchema
>;

export const carrierDriverListQuerySchema = z.object({
  /** Include archived drivers after the current ones. */
  includeArchived: z.stringbool().default(false),
});

export class CarrierDriverListQueryDto extends createZodDto(
  carrierDriverListQuerySchema
) {}

const carrierDriverSchema = z.object({
  id: z.uuid(),
  carrierId: z.uuid(),
  name: z.string(),
  email: z.email(),
  phone: z.string().nullable(),
  archivedAt: isoDateTimeSchema.nullable(),
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
});

export class CarrierDriverResponseDto extends createZodDto(
  carrierDriverSchema
) {}

export type CarrierDriverResponseInput = z.input<typeof carrierDriverSchema>;

const carrierDriverListResponseSchema = z.object({
  data: z.array(carrierDriverSchema),
});

export class CarrierDriverListResponseDto extends createZodDto(
  carrierDriverListResponseSchema
) {}

export type CarrierDriverListResponseInput = z.input<
  typeof carrierDriverListResponseSchema
>;
