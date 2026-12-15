import type { DeliveryAccessorial } from "@/core/database/schemas";

import type { DetentionSnapshot } from "./detention-sync-plan";

type ApprovedReceivable = Pick<
  DeliveryAccessorial,
  | "minutes"
  | "amountCents"
  | "rateCents"
  | "freeMinutes"
  | "roundingMinutes"
  | "ruleSource"
  | "currency"
  | "waitStartedAt"
  | "waitEndedAt"
>;

/**
 * The detention owed to a carrier without its own terms: what the customer
 * was charged, as approved (adjustments included), with its rule snapshot.
 * Null when that is nothing. Carriers with terms are calculated from the
 * stop's taps instead (`carrier-payee.ts`, `CarrierDetentionService`).
 */
export function mirrorCustomerDetention(
  receivable: ApprovedReceivable
): DetentionSnapshot | null {
  const {
    minutes,
    rateCents,
    freeMinutes,
    roundingMinutes,
    ruleSource,
    waitStartedAt,
    waitEndedAt,
    amountCents,
  } = receivable;

  // The database requires these on detention rows; null means a lumper row.
  if (
    minutes === null ||
    rateCents === null ||
    freeMinutes === null ||
    roundingMinutes === null ||
    ruleSource === null ||
    waitStartedAt === null ||
    waitEndedAt === null ||
    amountCents <= 0
  ) {
    return null;
  }

  return {
    minutes,
    rateCents,
    freeMinutes,
    roundingMinutes,
    ruleSource,
    waitStartedAt,
    waitEndedAt,
    amountCents,
    currency: receivable.currency,
  };
}
