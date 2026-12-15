import type { Delivery } from "@/core/database/schemas";

/** Thresholds for driver check-ins, approved with the check-call plan (2026-11-17). */
export const CHECK_IN_THRESHOLDS = {
  /** A driver who has not replied in this long is not going to: call them. */
  replyWindowMs: 10 * 60_000,
  /** At most one automatic check-in per load in this long, so a late load is not a stream of pings. */
  automaticCooldownMs: 60 * 60_000,
  /** An answer this recent still explains the load; asking again would nag. */
  answerStandsMs: 60 * 60_000,
} as const;

/** What the rules read about a delivery, under its lock. */
export type CheckInContext = {
  deliveryStatus: Delivery["status"];
  /** The accepted assignment; null while nobody holds the load. */
  assignment: { startedAt: Date | null } | null;
  /** A check-in is waiting for this assignment's driver. */
  hasOpenCheckIn: boolean;
  lastAutomaticRequestedAt: Date | null;
  lastAnsweredAt: Date | null;
};

export type CheckInBlocker = "no_driver_on_the_road" | "already_open";

/**
 * Why a dispatcher cannot ask now, or null when they can: the load must be
 * active with a driver who has started it, and nothing may be waiting.
 */
export function manualCheckInBlocker(
  context: CheckInContext
): CheckInBlocker | null {
  if (context.deliveryStatus !== "active" || !context.assignment?.startedAt) {
    return "no_driver_on_the_road";
  }

  return context.hasOpenCheckIn ? "already_open" : null;
}

/**
 * Whether the attention scan may ask: as a dispatcher could, and no
 * automatic check-in in the last hour, and no answer from the last hour that
 * still explains the load.
 */
export function allowsAutomaticCheckIn(context: CheckInContext, nowMs: number) {
  if (manualCheckInBlocker(context) !== null) {
    return false;
  }

  return (
    !isWithin(
      context.lastAutomaticRequestedAt,
      nowMs,
      CHECK_IN_THRESHOLDS.automaticCooldownMs
    ) &&
    !isWithin(context.lastAnsweredAt, nowMs, CHECK_IN_THRESHOLDS.answerStandsMs)
  );
}

function isWithin(at: Date | null, nowMs: number, windowMs: number) {
  return at !== null && nowMs - at.getTime() < windowMs;
}
