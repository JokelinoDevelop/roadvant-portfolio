import type { DeliveryAccessorial } from "@/core/database/schemas";

import { calculateDetention } from "./detention-calculation";
import type { DetentionRules, StopTimes } from "./detention-calculation";

/** Where a stored snapshot's rules came from, including a carrier's terms. */
export type DetentionRuleSource = NonNullable<
  DeliveryAccessorial["ruleSource"]
>;

export type DetentionSnapshot = {
  minutes: number;
  rateCents: number;
  freeMinutes: number;
  roundingMinutes: number;
  ruleSource: DetentionRuleSource;
  waitStartedAt: Date;
  waitEndedAt: Date;
  amountCents: number;
  currency: string;
};

type ExistingDetention = Pick<
  DeliveryAccessorial,
  | "id"
  | "status"
  | "adjustedAt"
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

/** Current rules for a new row: the customer's, or a carrier's (payables). */
type SyncRules = Omit<DetentionRules, "source"> & {
  source: DetentionRuleSource;
};

export type DetentionSyncPlan =
  | { action: "none" }
  | { action: "create"; values: DetentionSnapshot }
  | { action: "update"; id: string; values: DetentionSnapshot }
  | { action: "remove"; id: string };

/**
 * What a stop's timestamps change about its detention row.
 *
 * - A row is created only when the charge is more than zero (billable
 *   minutes after free time and rounding, at a configured, non-zero rate), so
 *   the review queue holds real charges only. It snapshots the current rules.
 * - A pending, unadjusted row is recalculated with its own snapshot, never the
 *   current settings; it is removed when the corrected wait is no longer
 *   billable or a tap was cleared.
 * - Approved, waived, billed and broker-adjusted rows are never touched.
 */
export function planDetentionSync(
  existing: ExistingDetention | null,
  stop: StopTimes,
  currentRules: SyncRules
): DetentionSyncPlan {
  if (existing) {
    return planExisting(existing, stop);
  }

  if (currentRules.rateCents === null) {
    return { action: "none" };
  }

  const values = snapshotFor(stop, {
    ...currentRules,
    rateCents: currentRules.rateCents,
  });

  return values ? { action: "create", values } : { action: "none" };
}

function planExisting(
  existing: ExistingDetention,
  stop: StopTimes
): DetentionSyncPlan {
  if (existing.status !== "pending" || existing.adjustedAt !== null) {
    return { action: "none" };
  }

  const snapshotRules = snapshotRulesOf(existing);

  if (!snapshotRules) {
    return { action: "none" };
  }

  const values = snapshotFor(stop, snapshotRules);

  if (!values) {
    return { action: "remove", id: existing.id };
  }

  const unchanged =
    values.minutes === existing.minutes &&
    values.amountCents === existing.amountCents &&
    values.waitStartedAt.getTime() === existing.waitStartedAt?.getTime() &&
    values.waitEndedAt.getTime() === existing.waitEndedAt?.getTime();

  return unchanged
    ? { action: "none" }
    : { action: "update", id: existing.id, values };
}

type SnapshotRules = Omit<DetentionRules, "rateCents" | "source"> & {
  rateCents: number;
  source: DetentionRuleSource;
};

function snapshotRulesOf(existing: ExistingDetention): SnapshotRules | null {
  const { rateCents, freeMinutes, roundingMinutes, ruleSource } = existing;

  // The database requires these on detention rows; null means a lumper row.
  if (
    rateCents === null ||
    freeMinutes === null ||
    roundingMinutes === null ||
    ruleSource === null
  ) {
    return null;
  }

  return {
    rateCents,
    freeMinutes,
    roundingMinutes,
    source: ruleSource,
    currency: existing.currency,
  };
}

function snapshotFor(
  stop: StopTimes,
  rules: SnapshotRules
): DetentionSnapshot | null {
  const calculation = calculateDetention(stop, rules);

  // A zero rate (e.g. a customer who never pays detention) bills nothing.
  if (!calculation.known || !calculation.amountCents) {
    return null;
  }

  return {
    minutes: calculation.billableMinutes,
    rateCents: rules.rateCents,
    freeMinutes: rules.freeMinutes,
    roundingMinutes: rules.roundingMinutes,
    ruleSource: rules.source,
    waitStartedAt: calculation.waitStartedAt,
    waitEndedAt: calculation.waitEndedAt,
    amountCents: calculation.amountCents,
    currency: rules.currency,
  };
}
