import { createZodDto } from "nestjs-zod";
import { z } from "zod";

import { isoDateTimeSchema } from "@/common/schemas/date.schema";

const stopTypePerformanceSchema = z.object({
  /** Null until a completed load has an arrival against an appointment end. */
  onTimePercent: z.number().nullable(),
  averageDwellMinutes: z.number().nullable(),
});

const customerPerformanceResponseSchema = z.object({
  /**
   * The period the figures cover: loads created from `from` to `to`
   * (inclusive) on the organization's calendar. Null is all-time.
   */
  range: z
    .object({ from: z.string(), to: z.string(), timeZone: z.string() })
    .nullable(),
  loads: z.object({
    /** The customer's loads, cancelled ones excluded. */
    total: z.number().int(),
    completed: z.number().int(),
    /** When the most recent of those loads was created. */
    lastLoadAt: isoDateTimeSchema.nullable(),
  }),
  /**
   * The customer's rates on its completed loads, one entry per currency.
   * Rates are in US cents today, so there is at most one, and none until a
   * completed load has a rate.
   */
  revenue: z.array(
    z.object({
      currency: z.string(),
      /** Completed loads with a rate. */
      loads: z.number().int(),
      amountCents: z.number().int(),
    })
  ),
  pickup: stopTypePerformanceSchema,
  dropoff: stopTypePerformanceSchema,
  /** Detention charged to the customer that is not waived, one entry per currency. */
  detention: z.array(
    z.object({
      currency: z.string(),
      count: z.number().int(),
      amountCents: z.number().int(),
    })
  ),
});

export class CustomerPerformanceResponseDto extends createZodDto(
  customerPerformanceResponseSchema
) {}

export type CustomerPerformanceResponseInput = z.input<
  typeof customerPerformanceResponseSchema
>;
