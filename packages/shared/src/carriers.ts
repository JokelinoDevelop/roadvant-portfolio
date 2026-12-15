/**
 * Carrier vocabulary and limits: the trucking companies a broker hires to
 * move a load. The API, the broker app and the driver app read these so
 * validation cannot drift.
 */

/**
 * - `active`: can be assigned to new loads.
 * - `blocked`: the broker stopped working with them (safety, fraud, service);
 *   existing loads keep the carrier, new loads cannot use it.
 */
export const CARRIER_STATUSES = ["active", "blocked"] as const;

export type CarrierStatus = (typeof CARRIER_STATUSES)[number];

/** FMCSA docket (MC) numbers have up to 7 digits, USDOT numbers up to 8. */
export const MAX_CARRIER_NUMBER_DIGITS = 8;

/** Truck and trailer unit numbers as painted on the equipment. */
export const MAX_EQUIPMENT_NUMBER_LENGTH = 20;

/**
 * The canonical form of an MC or DOT number: its digits without leading
 * zeros, so "MC-012345", "mc 12345" and "12345" are the same carrier. Null
 * for blank input; `undefined` when the input carries no usable digits or
 * too many, so callers can reject it instead of silently dropping it.
 */
export function normalizeCarrierNumber(
  input: string | null | undefined
): string | null | undefined {
  const trimmed = input?.trim() ?? "";

  if (trimmed === "") {
    return null;
  }

  // Accept an optional "MC"/"USDOT"/"DOT" prefix and the separators people
  // type between groups; anything else (letters inside, other symbols) is invalid.
  const withoutPrefix = trimmed.replace(/^(?:mc|usdot|dot)[\s#:-]*/iu, "");

  if (!/^[\d\s.-]+$/u.test(withoutPrefix)) {
    return undefined;
  }

  const digits = withoutPrefix.replaceAll(/\D/gu, "").replace(/^0+/u, "");

  if (digits === "" || digits.length > MAX_CARRIER_NUMBER_DIGITS) {
    return undefined;
  }

  return digits;
}
