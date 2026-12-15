/** Whole units with up to two decimals, e.g. "2450" or "2450.50"; empty means none. */
export const MONEY_INPUT_PATTERN = /^(?:\d{1,7}(?:\.\d{1,2})?)?$/u;

/**
 * Converts a validated money input to whole minor units (cents) without
 * floating-point arithmetic, so "19.99" is exactly 1999. Empty means none.
 */
export function moneyInputToCents(input: string): number | null {
  const trimmed = input.trim();

  if (!trimmed) {
    return null;
  }

  if (!MONEY_INPUT_PATTERN.test(trimmed)) {
    throw new Error(`Invalid money input: ${trimmed}`);
  }

  const [units = "0", cents = ""] = trimmed.split(".");

  return Number(units) * 100 + Number(cents.padEnd(2, "0"));
}

/** The form value for stored cents: "2450.50", or empty when none is set. */
export function centsToMoneyInput(cents: number | null) {
  if (cents === null) {
    return "";
  }

  const units = Math.floor(cents / 100);
  const remainder = cents % 100;

  return remainder === 0
    ? String(units)
    : `${units}.${String(remainder).padStart(2, "0")}`;
}

/**
 * "$1,250.50" for an amount in minor units of an ISO 4217 currency: the one
 * format for an exact amount, always with cents. Shown on its own, set it in
 * `font-money`, not `font-mono`.
 */
export function formatMoney(cents: number, currency: string) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
  }).format(cents / 100);
}

/** "$258.4K" for a headline figure; the exact amount belongs in a title. */
export function formatCompactMoney(cents: number, currency: string) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(cents / 100);
}
