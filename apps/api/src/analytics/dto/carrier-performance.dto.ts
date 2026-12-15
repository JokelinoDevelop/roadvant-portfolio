import { createZodDto } from "nestjs-zod";
import { z } from "zod";

import { isoDateTimeSchema } from "@/common/schemas/date.schema";

const stopTypePerformanceSchema = z.object({
  /** Null until a completed load has an arrival against an appointment end. */
  onTimePercent: z.number().nullable(),
  averageDwellMinutes: z.number().nullable(),
});

const carrierPerformanceResponseSchema = z.object({
  loads: z.object({
    /** Loads assigned to the carrier, cancelled ones excluded. */
    total: z.number().int(),
    completed: z.number().int(),
    /** When the most recent of those loads was created. */
    lastLoadAt: isoDateTimeSchema.nullable(),
  }),
  pickup: stopTypePerformanceSchema,
  dropoff: stopTypePerformanceSchema,
  /**
   * Detention owed to the carrier that is not waived, one entry per currency.
   * Empty for actors who cannot read rates.
   */
  detention: z.array(
    z.object({
      currency: z.string(),
      count: z.number().int(),
      amountCents: z.number().int(),
    })
  ),
});

export class CarrierPerformanceResponseDto extends createZodDto(
  carrierPerformanceResponseSchema
) {}

export type CarrierPerformanceResponseInput = z.input<
  typeof carrierPerformanceResponseSchema
>;
