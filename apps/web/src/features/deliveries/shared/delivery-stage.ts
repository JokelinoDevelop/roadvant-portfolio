import type { ProgressStage } from "@/components/app/progress-track";
import type { TimeState } from "@/components/app/time-state";

import type { DeliveryListItem } from "../deliveries.types";

type StageFields = Pick<
  DeliveryListItem,
  "status" | "stopProgress" | "nextStop"
>;

/**
 * Where a load stands on the five-step track, by the same rules as the
 * board summary's stage counts: no driver yet is booked, on site at a pickup
 * is at pickup, no stop departed is dispatched, anything else active is in
 * transit. A cancelled load has no stage any more.
 */
export function deliveryStage({
  status,
  stopProgress,
  nextStop,
}: StageFields): ProgressStage | null {
  switch (status) {
    case "draft":
    case "awaiting_driver": {
      return "booked";
    }

    case "completed": {
      return "delivered";
    }

    case "cancelled": {
      return null;
    }

    case "active": {
      if (
        nextStop?.type === "pickup" &&
        nextStop.arrivedAt !== null &&
        nextStop.departedAt === null
      ) {
        return "at_pickup";
      }

      return stopProgress.completed === 0 ? "dispatched" : "in_transit";
    }

    default: {
      return null;
    }
  }
}

/**
 * How long ago a stop's appointment window closed without an arrival: the
 * API's "late" Needs attention rule, which the board's time state reads, so
 * the load's own page can apply the same rule to its next stop. Null while
 * the stop is not late.
 */
export function stopLateByMs(
  stop: { appointmentEnd: string | null; arrivedAt: string | null },
  now: number
) {
  if (stop.arrivedAt !== null || stop.appointmentEnd === null) {
    return null;
  }

  const end = Date.parse(stop.appointmentEnd);

  return end < now ? now - end : null;
}

/**
 * How a load stands against its next appointment, from the API's Needs
 * attention reasons: late once the window has closed, at risk while projected
 * late or still without a driver near pickup, otherwise on time.
 */
export function deliveryTimeState({
  attentionReasons,
}: Pick<DeliveryListItem, "attentionReasons">): TimeState {
  if (attentionReasons.some(({ kind }) => kind === "late")) {
    return "late";
  }

  if (
    attentionReasons.some(
      ({ kind }) => kind === "running_late" || kind === "no_driver"
    )
  ) {
    return "at-risk";
  }

  return "on-time";
}
