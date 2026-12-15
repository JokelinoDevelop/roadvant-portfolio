import { CARRIER_STATUSES } from "@roadvant/shared/carriers";
import { createZodDto } from "nestjs-zod";
import { z } from "zod";

import { isoDateTimeSchema } from "@/common/schemas/date.schema";

export const carrierResponseSchema = z.object({
  id: z.uuid(),
  organizationId: z.uuid(),
  name: z.string(),
  /** Normalized: digits only, no leading zeros. */
  mcNumber: z.string().nullable(),
  dotNumber: z.string().nullable(),
  status: z.enum(CARRIER_STATUSES),
  archivedAt: isoDateTimeSchema.nullable(),
  contactName: z.string().nullable(),
  contactEmail: z.string().nullable(),
  contactPhone: z.string().nullable(),
  dispatchEmail: z.string().nullable(),
  notes: z.string().nullable(),
  /** Free time granted to the carrier; null mirrors the customer charge. */
  detentionFreeMinutes: z.number().int().nullable(),
  /** Hourly detention owed to the carrier; null mirrors the customer charge. */
  detentionRateCents: z.number().int().nullable(),
  createdBy: z.uuid(),
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
});

export class CarrierResponseDto extends createZodDto(carrierResponseSchema) {}

export type CarrierResponseInput = z.input<typeof carrierResponseSchema>;
