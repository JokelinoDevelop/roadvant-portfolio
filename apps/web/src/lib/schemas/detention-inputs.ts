import { MAX_DETENTION_FREE_MINUTES } from "@roadvant/shared/accessorials";
import { z } from "zod";

import { MONEY_INPUT_PATTERN, moneyInputToCents } from "@/lib/money";

/**
 * Typed detention fields shared by the organization defaults and customer
 * overrides. Both parse a text input; empty means "not set".
 */
export const freeMinutesInputSchema = z
  .string()
  .trim()
  .regex(/^\d*$/u, "Enter whole minutes.")
  .refine(
    (value) => value === "" || Number(value) <= MAX_DETENTION_FREE_MINUTES,
    `At most ${MAX_DETENTION_FREE_MINUTES} minutes.`
  )
  .transform((value) => (value === "" ? null : Number(value)));

export const hourlyRateInputSchema = z
  .string()
  .trim()
  .regex(MONEY_INPUT_PATTERN, "Enter an amount like 75 or 75.50.")
  .transform(moneyInputToCents);

/** The form value for stored minutes: "120", or empty when none is set. */
export function minutesToInput(minutes: number | null) {
  return minutes === null ? "" : String(minutes);
}
