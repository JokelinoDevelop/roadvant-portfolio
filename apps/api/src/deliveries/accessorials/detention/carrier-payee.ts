import type { DetentionRules } from "./detention-calculation";

/** A carrier's detention terms; null fields mirror the customer's rules. */
export type CarrierDetentionTerms = {
  detentionFreeMinutes: number | null;
  detentionRateCents: number | null;
};

/** The carrier a payable is owed to and the terms it was booked with. */
export type CarrierPayee = { carrierId: string; terms: CarrierDetentionTerms };

/** A driver request that was accepted, with whose driver it was. */
export type AcceptedRequest = {
  carrierId: string | null;
  terms: CarrierDetentionTerms;
  acceptedAt: Date;
  /** When the assignment ended (driver cancellation or broker revocation). */
  endedAt: Date | null;
};

/**
 * Who is owed detention for a wait that started at `waitStartedAt`: the
 * carrier of the driver assigned to that wait. Among assignments still
 * running when the wait started, the one accepted latest before it wins;
 * when none was accepted yet (times are often entered afterwards, earlier
 * than the driver tapped accept), the first one accepted after it. A request
 * without a carrier is the organization's own driver, so nobody is owed.
 * Without any such assignment (progress recorded by hand), the load's
 * current carrier is.
 */
export function carrierPayeeFor(
  waitStartedAt: Date,
  requests: AcceptedRequest[],
  loadCarrier: CarrierPayee | null
): CarrierPayee | null {
  const running = requests
    .filter(({ endedAt }) => endedAt === null || endedAt > waitStartedAt)
    .toSorted((a, b) => a.acceptedAt.getTime() - b.acceptedAt.getTime());

  const acceptedBefore = running.filter(
    ({ acceptedAt }) => acceptedAt <= waitStartedAt
  );

  const firstAfter = running.find(
    ({ acceptedAt }) => acceptedAt > waitStartedAt
  );

  const assigned = acceptedBefore.at(-1) ?? firstAfter;

  if (!assigned) {
    return loadCarrier;
  }

  return assigned.carrierId === null
    ? null
    : { carrierId: assigned.carrierId, terms: assigned.terms };
}

export function hasOwnTerms(terms: CarrierDetentionTerms) {
  return (
    terms.detentionFreeMinutes !== null || terms.detentionRateCents !== null
  );
}

/**
 * The rules a carrier with its own terms is owed under: each term it has
 * replaces the customer's, rounding and currency stay the organization's.
 */
export function carrierDetentionRules(
  customerRules: DetentionRules,
  terms: CarrierDetentionTerms
) {
  return {
    freeMinutes: terms.detentionFreeMinutes ?? customerRules.freeMinutes,
    rateCents: terms.detentionRateCents ?? customerRules.rateCents,
    roundingMinutes: customerRules.roundingMinutes,
    currency: customerRules.currency,
    source: "carrier" as const,
  };
}
