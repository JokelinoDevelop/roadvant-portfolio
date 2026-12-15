import type { DeliveryDetail, DeliveryStop } from "../../deliveries.types";
import { stopLateByMs } from "../../shared/delivery-stage";
import {
  isStopComplete,
  sortAndNumberStopsByPosition,
} from "../../stops/stop-format";

/** An ETA within this much of the window's end is cutting it close. */
const AT_RISK_MS = 30 * 60_000;

/** A pickup this close with nobody on the load is at risk. */
const UNASSIGNED_AT_RISK_MS = 2 * 60 * 60_000;

export type NumberedStop = { stop: DeliveryStop; number: number };

/** The headline's time state while a stop is still ahead. */
export type AheadTone = "on-time" | "at-risk";

/**
 * What the load's header says and offers as its main button, by the load's
 * state:
 *
 * - `plan_route`: a draft without stops; add one.
 * - `needs_driver`: no driver has the load (none asked, or the last request
 *   was declined, revoked or expired); pick one and send the request.
 * - `awaiting_driver`: a request is out and still open.
 *
 *   Both carry `lateByMs` once the next stop's window has closed with no
 *   arrival, the board's late rule, so the page and the board agree.
 * - `to_stop`: on the road toward the next stop and not late; record the
 *   arrival when it happens.
 * - `late`: the next stop's ETA (or, without one, the clock) is past its window.
 * - `on_site`: arrived at the next stop, not yet departed.
 * - `ready_to_complete`: every stop departed, with or without a driver;
 *   complete the delivery.
 * - `delivered`, `cancelled`: closed.
 */
export type NextStep =
  | { kind: "plan_route" }
  | {
      kind: "needs_driver";
      pickup: NumberedStop | null;
      tone: AheadTone;
      /** Until the pickup window opens; null without a window or once open. */
      startsInMs: number | null;
      /** Since the next stop's window closed with no arrival; null if not late. */
      lateByMs: number | null;
    }
  | {
      kind: "awaiting_driver";
      pickup: NumberedStop | null;
      /** Since the next stop's window closed with no arrival; null if not late. */
      lateByMs: number | null;
    }
  | {
      kind: "to_stop";
      next: NumberedStop;
      tone: AheadTone;
      /** Until the window opens; null without a window start or once open. */
      startsInMs: number | null;
      etaAt: string | null;
    }
  | {
      kind: "late";
      next: NumberedStop;
      /** How far past the window's end: the ETA's, or now's without an ETA. */
      lateByMs: number;
      etaAt: string | null;
    }
  | { kind: "on_site"; next: NumberedStop; arrivedAt: string }
  | { kind: "ready_to_complete" }
  | { kind: "delivered"; last: NumberedStop | null }
  | { kind: "cancelled" };

/** The load's next step at `now` (the client clock, in ms). */
export function nextStepFor(delivery: DeliveryDetail, now: number): NextStep {
  const ordered = sortAndNumberStopsByPosition(delivery.stops);

  if (delivery.status === "cancelled") {
    return { kind: "cancelled" };
  }

  if (delivery.status === "completed") {
    return { kind: "delivered", last: ordered.at(-1) ?? null };
  }

  if (ordered.length === 0) {
    return { kind: "plan_route" };
  }

  // Completing needs only departures, so it can close a load with no driver
  // yet (progress recorded from the office).
  if (
    delivery.status !== "draft" &&
    ordered.every(({ stop }) => isStopComplete(stop))
  ) {
    return { kind: "ready_to_complete" };
  }

  if (delivery.status === "draft" || delivery.status === "awaiting_driver") {
    return beforeDriver(delivery, ordered, now);
  }

  return onTheRoad(delivery, ordered, now);
}

function beforeDriver(
  delivery: DeliveryDetail,
  ordered: NumberedStop[],
  now: number
): NextStep {
  const pickup =
    ordered.find(({ stop }) => stop.type === "pickup") ?? ordered[0] ?? null;

  const request = delivery.currentRequest;
  const next = ordered.find(({ stop }) => !isStopComplete(stop));
  const lateByMs = next ? stopLateByMs(next.stop, now) : null;

  const requestOpen =
    request !== null &&
    !request.expired &&
    (request.state === "pending" || request.state === "accepted");

  if (requestOpen) {
    return { kind: "awaiting_driver", pickup, lateByMs };
  }

  const start = pickup?.stop.appointmentStart
    ? Date.parse(pickup.stop.appointmentStart)
    : null;

  const startsInMs = start !== null && start > now ? start - now : null;

  return {
    kind: "needs_driver",
    pickup,
    startsInMs,
    lateByMs,
    tone:
      start !== null && start - now <= UNASSIGNED_AT_RISK_MS
        ? "at-risk"
        : "on-time",
  };
}

function onTheRoad(
  delivery: DeliveryDetail,
  ordered: NumberedStop[],
  now: number
): NextStep {
  const next = ordered.find(({ stop }) => !isStopComplete(stop));

  if (!next) {
    return { kind: "ready_to_complete" };
  }

  if (next.stop.arrivedAt) {
    return { kind: "on_site", next, arrivedAt: next.stop.arrivedAt };
  }

  const end = instantOf(next.stop.appointmentEnd);
  const start = instantOf(next.stop.appointmentStart);
  const { eta } = delivery;
  const etaMs = instantOf(eta?.at ?? null);
  const lateByMs = lateBy(eta, end, etaMs, now);

  if (lateByMs > 0) {
    return { kind: "late", next, lateByMs, etaAt: eta?.at ?? null };
  }

  const margin = end === null ? null : (etaMs ?? now) - end;

  return {
    kind: "to_stop",
    next,
    etaAt: eta?.at ?? null,
    startsInMs: start !== null && start > now ? start - now : null,
    tone: margin !== null && margin > -AT_RISK_MS ? "at-risk" : "on-time",
  };
}

function instantOf(value: string | null) {
  return value === null ? null : Date.parse(value);
}

/**
 * How far past the window's end the load will arrive: the API's judgement of
 * a live ETA when it has one, else the ETA or the clock against the end.
 */
function lateBy(
  eta: DeliveryDetail["eta"],
  end: number | null,
  etaMs: number | null,
  now: number
) {
  if (eta && eta.minutesFromWindow !== null) {
    return eta.minutesFromWindow * 60_000;
  }

  return end === null ? 0 : (etaMs ?? now) - end;
}
