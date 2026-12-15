import {
  DETENTION_ROUNDING_OPTIONS,
  MAX_DETENTION_FREE_MINUTES,
  isSupportedCurrency,
  MAX_DETENTION_RATE_CENTS,
} from "@roadvant/shared/accessorials";
import { createZodDto } from "nestjs-zod";
import { z } from "zod";

const roundingSchema = z
  .number()
  .int()
  .refine(
    (minutes) =>
      // SAFETY: widening the literal tuple to number[] only enables `includes`.
      (DETENTION_ROUNDING_OPTIONS as readonly number[]).includes(minutes),
    { message: `Must be one of ${DETENTION_ROUNDING_OPTIONS.join(", ")}` }
  );

export const accessorialSettingsSchema = z.strictObject({
  /** ISO 4217 code with two decimals; applies to charges created from now on. */
  currency: z.string().refine(isSupportedCurrency, {
    message: "Must be an ISO 4217 currency with two decimal places",
  }),
  detentionFreeMinutes: z.number().int().min(0).max(MAX_DETENTION_FREE_MINUTES),
  /** Hourly rate in minor units; null turns automatic detention off. */
  detentionRateCents: z
    .number()
    .int()
    .min(0)
    .max(MAX_DETENTION_RATE_CENTS)
    .nullable(),
  /** Billable minutes are rounded down to this increment. */
  detentionRoundingMinutes: roundingSchema,
});

export class AccessorialSettingsDto extends createZodDto(
  accessorialSettingsSchema
) {}

export class AccessorialSettingsResponseDto extends createZodDto(
  accessorialSettingsSchema
) {}

export type AccessorialSettingsInput = z.infer<
  typeof accessorialSettingsSchema
>;
