import { createZodDto } from "nestjs-zod";
import { z } from "zod";

import { isoDateTimeSchema } from "@/common/schemas/date.schema";

const stopTypePerformanceSchema = z.object({
  /** Null until a completed load has an arrival against an appointment end. */
  onTimePercent: z.number().nullable(),
  averageDwellMinutes: z.number().nullable(),
});

const rosterDriverPerformanceResponseSchema = z.object({
  loads: z.object({
    /** Loads run by the driver, cancelled ones excluded. */
    total: z.number().int(),
    completed: z.number().int(),
    /** Of those, the loads created in the last 30 days. */
    last30Days: z.number().int(),
    /** When the most recent of those loads was created. */
    lastLoadAt: isoDateTimeSchema.nullable(),
  }),
  pickup: stopTypePerformanceSchema,
  dropoff: stopTypePerformanceSchema,
});

export class RosterDriverPerformanceResponseDto extends createZodDto(
  rosterDriverPerformanceResponseSchema
) {}

export type RosterDriverPerformanceResponseInput = z.input<
  typeof rosterDriverPerformanceResponseSchema
>;
