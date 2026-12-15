/**
 * Accessorial charges (detention, lumper) vocabulary and limits. The API, the
 * broker app and the driver app all read these so validation cannot drift.
 */

export const ACCESSORIAL_KINDS = ["detention", "lumper"] as const;

export type AccessorialKind = (typeof ACCESSORIAL_KINDS)[number];

/**
 * Who settles a charge with the broker:
 * - `receivable`: the customer pays the broker (detention and lumper).
 * - `payable`: the broker pays the carrier (detention passed on to the carrier).
 */
export const ACCESSORIAL_PARTIES = ["receivable", "payable"] as const;

export type AccessorialParty = (typeof ACCESSORIAL_PARTIES)[number];

/**
 * - `pending`: calculated or reported, waiting for the broker's review.
 * - `approved`: the broker will bill it (receivable) or pay it (payable).
 * - `waived`: the broker decided not to bill or pay it.
 * - `billed`: a receivable included in an invoice; final.
 * - `paid`: a payable settled with the carrier; final.
 */
export const ACCESSORIAL_STATUSES = [
  "pending",
  "approved",
  "waived",
  "billed",
  "paid",
] as const;

export type AccessorialStatus = (typeof ACCESSORIAL_STATUSES)[number];

/** Industry-standard free time before detention starts. */
export const DEFAULT_DETENTION_FREE_MINUTES = 120;

/** Billable detention is rounded down to this many minutes by default. */
export const DEFAULT_DETENTION_ROUNDING_MINUTES = 15;

export const DEFAULT_ACCESSORIAL_CURRENCY = "USD";

/** The increments a broker can choose; each divides an hour evenly. */
export const DETENTION_ROUNDING_OPTIONS = [1, 5, 6, 10, 15, 30, 60] as const;

/** One day of free time is far beyond any real detention agreement. */
export const MAX_DETENTION_FREE_MINUTES = 24 * 60;

/** $10,000 an hour (or the equivalent): beyond any real detention rate. */
export const MAX_DETENTION_RATE_CENTS = 1_000_000;

/** $10,000 (or the equivalent): beyond any real lumper or detention charge. */
export const MAX_ACCESSORIAL_AMOUNT_CENTS = 1_000_000;

/** A week of waiting: beyond any real detention. */
export const MAX_DETENTION_MINUTES = 7 * 24 * 60;

/**
 * Billable detention for a wait: the minutes past free time, rounded down to
 * the increment. The API bills with this and settings shows it as an example.
 */
export function billableDetentionMinutes(
  waitMinutes: number,
  rules: { freeMinutes: number; roundingMinutes: number }
) {
  const overMinutes = Math.max(0, waitMinutes - rules.freeMinutes);

  return (
    Math.floor(overMinutes / rules.roundingMinutes) * rules.roundingMinutes
  );
}

/** The charge for `minutes` at an hourly rate, to the nearest cent. */
export function detentionAmountCents(minutes: number, rateCents: number) {
  return Math.round((minutes * rateCents) / 60);
}

export const MAX_ACCESSORIAL_NOTE_LENGTH = 1000;

export const MAX_LUMPER_PAYMENT_NOTE_LENGTH = 200;

/** ISO 4217 alphabetic currency code. */
export const CURRENCY_CODE_PATTERN = /^[A-Z]{3}$/u;

export const ACCESSORIAL_ACTIONS = [
  "approve",
  "waive",
  "adjust",
  "bill",
  "mark_paid",
] as const;

export type AccessorialAction = (typeof ACCESSORIAL_ACTIONS)[number];

/**
 * The statuses each broker action applies to. Approving undoes a waiver;
 * adjusting keeps the status; billing and paying are final, so nothing
 * applies after them.
 */
const ACTION_SOURCE_STATUSES: Record<
  AccessorialAction,
  readonly AccessorialStatus[]
> = {
  approve: ["pending", "waived"],
  waive: ["pending", "approved"],
  adjust: ["pending", "approved"],
  bill: ["approved"],
  mark_paid: ["approved"],
};

/** Billing settles with the customer, paying settles with the carrier. */
const PARTY_ONLY_ACTIONS: Partial<Record<AccessorialAction, AccessorialParty>> =
  {
    bill: "receivable",
    mark_paid: "payable",
  };

export function canApplyAccessorialAction(
  party: AccessorialParty,
  status: AccessorialStatus,
  action: AccessorialAction
) {
  const onlyFor = PARTY_ONLY_ACTIONS[action];

  return (
    (onlyFor === undefined || onlyFor === party) &&
    ACTION_SOURCE_STATUSES[action].includes(status)
  );
}

/**
 * Amounts are stored in hundredths, so only ISO 4217 currencies with two
 * minor-unit digits are accepted (USD, CAD, EUR, MXN…, not JPY or KWD).
 */
export function isSupportedCurrency(code: string) {
  if (!CURRENCY_CODE_PATTERN.test(code)) {
    return false;
  }

  const known = Intl.supportedValuesOf("currency").includes(code);

  return (
    known &&
    new Intl.NumberFormat("en-US", {
      currency: code,
      style: "currency",
    }).resolvedOptions().maximumFractionDigits === 2
  );
}
