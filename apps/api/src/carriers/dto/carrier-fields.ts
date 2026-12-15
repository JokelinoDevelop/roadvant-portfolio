import {
  MAX_DETENTION_FREE_MINUTES,
  MAX_DETENTION_RATE_CENTS,
} from "@roadvant/shared/accessorials";
import {
  MAX_CARRIER_NUMBER_DIGITS,
  normalizeCarrierNumber,
} from "@roadvant/shared/carriers";
import { z } from "zod";

export const optionalEmail = z
  .string()
  .trim()
  .max(320)
  .nullable()
  .overwrite((value) => (value === "" ? null : value))
  .refine((value) => value === null || z.email().safeParse(value).success, {
    message: "Invalid email address",
  })
  .optional();

const NORMALIZED_CARRIER_NUMBER = /^[1-9]\d{0,7}$/u;

/** The normalized number, null for blank input, or the input itself when it cannot be normalized. */
function normalizedOrRaw(value: string | null) {
  if (value === null) {
    return null;
  }

  const normalized = normalizeCarrierNumber(value);

  return normalized === undefined ? value : normalized;
}

/**
 * An MC or DOT number stored normalized: digits only, no leading zeros, at
 * most `MAX_CARRIER_NUMBER_DIGITS`. Input that cannot be normalized stays
 * as typed and fails the check instead of being silently dropped.
 */
export const carrierNumber = (label: "MC" | "DOT") =>
  z
    .string()
    .max(30)
    .nullable()
    .overwrite(normalizedOrRaw)
    .refine(
      (value) => value === null || NORMALIZED_CARRIER_NUMBER.test(value),
      {
        message: `${label} number must contain 1 to ${MAX_CARRIER_NUMBER_DIGITS} digits`,
      }
    )
    .optional();

/** Null mirrors what the customer is charged; undefined leaves a PATCH field unchanged. */
export const carrierDetentionFreeMinutes = z
  .number()
  .int()
  .min(0)
  .max(MAX_DETENTION_FREE_MINUTES)
  .nullable()
  .optional();

export const carrierDetentionRateCents = z
  .number()
  .int()
  .min(0)
  .max(MAX_DETENTION_RATE_CENTS)
  .nullable()
  .optional();
