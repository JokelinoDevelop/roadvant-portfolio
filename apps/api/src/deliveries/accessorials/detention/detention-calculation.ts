/**
 * Detention: the shipper or receiver pays when a truck waits at their dock
 * beyond the free time. Pure rules, shared by automatic calculation and the
 * broker's review card.
 *
 * Billable wait at one stop:
 *
 *   counted wait = departedAt − max(arrivedAt, appointmentStart)
 *   billable     = max(0, counted wait − free minutes), rounded down to the increment
 *   amount       = billable minutes × hourly rate / 60, rounded to the cent
 *
 * Arriving before the appointment does not start the clock: the facility
 * owes nothing for time the driver chose to spend early, so counting starts at
 * the appointment start. A late arrival still counts from arrival; the broker
 * sees the arrival timing and can waive the charge.
 */

import {
  billableDetentionMinutes,
  detentionAmountCents,
} from "@roadvant/shared/accessorials";

export type DetentionRules = {
  freeMinutes: number;
  /** Null when neither the customer nor the organization has a rate. */
  rateCents: number | null;
  roundingMinutes: number;
  currency: string;
  source: "organization" | "customer";
};

export type OrganizationDetentionDefaults = {
  currency: string;
  detentionFreeMinutes: number;
  detentionRateCents: number | null;
  detentionRoundingMinutes: number;
};

export type CustomerDetentionOverride = {
  detentionFreeMinutes: number | null;
  detentionRateCents: number | null;
};

export type StopTimes = {
  appointmentStart: Date | null;
  arrivedAt: Date | null;
  departedAt: Date | null;
};

export type DetentionCalculation =
  | { known: false }
  | {
      known: true;
      waitStartedAt: Date;
      waitEndedAt: Date;
      /** Whole minutes counted, before free time. */
      waitMinutes: number;
      billableMinutes: number;
      /** Null when no rate is configured. */
      amountCents: number | null;
    };

const MINUTE_MS = 60_000;

/**
 * The rules for a customer's stop: each customer override replaces the
 * organization default it covers. The source says whether any override applied.
 */
export function resolveDetentionRules(
  defaults: OrganizationDetentionDefaults,
  customer: CustomerDetentionOverride
): DetentionRules {
  const overridden =
    customer.detentionFreeMinutes !== null ||
    customer.detentionRateCents !== null;

  return {
    freeMinutes: customer.detentionFreeMinutes ?? defaults.detentionFreeMinutes,
    rateCents: customer.detentionRateCents ?? defaults.detentionRateCents,
    roundingMinutes: defaults.detentionRoundingMinutes,
    currency: defaults.currency,
    source: overridden ? "customer" : "organization",
  };
}

/** Billable detention at one stop; unknown until both taps exist. */
export function calculateDetention(
  stop: StopTimes,
  rules: Pick<DetentionRules, "freeMinutes" | "rateCents" | "roundingMinutes">
): DetentionCalculation {
  const { arrivedAt, departedAt, appointmentStart } = stop;

  if (!(arrivedAt && departedAt)) {
    return { known: false };
  }

  const waitStartedAt =
    appointmentStart && appointmentStart > arrivedAt
      ? appointmentStart
      : arrivedAt;

  const waitMinutes = Math.max(
    0,
    Math.floor((departedAt.getTime() - waitStartedAt.getTime()) / MINUTE_MS)
  );

  const billableMinutes = billableDetentionMinutes(waitMinutes, rules);

  return {
    known: true,
    waitStartedAt,
    waitEndedAt: departedAt,
    waitMinutes,
    billableMinutes,
    amountCents:
      rules.rateCents === null
        ? null
        : detentionAmountCents(billableMinutes, rules.rateCents),
  };
}
