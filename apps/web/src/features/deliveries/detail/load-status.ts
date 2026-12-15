import type { StatusTone } from "@/components/app/status-badge";

import type { DeliveryDetail } from "../deliveries.types";
import { appointmentTiming } from "../shared/delivery-window-state";
import { deliveredOutcome } from "../shared/load-outcome";
import { loadStatus, loadStatusLabels } from "../shared/load-status";
import { requestDriverName } from "../shared/request-driver-name";
import { isStopComplete } from "../stops/stop-format";
import {
  formatCompactDuration,
  stopClock,
  stopDay,
  stopKind,
  stopTitle,
} from "./load-format";
import type { NextStep, NumberedStop } from "./next-step/next-step";

/**
 * The pill beside the load number: where the load stands, in the board's
 * own words, coloured by how it stands against its next appointment. How
 * late it is, and by how much, is in the line under the name.
 */
export type LoadBadge = { tone: StatusTone; label: string };

export function loadStatusBadge(
  delivery: DeliveryDetail,
  step: NextStep
): LoadBadge | null {
  if (step.kind === "delivered") {
    const { label, late } = deliveredOutcome(step.last?.stop ?? null);

    return { label, tone: late ? "late" : "on-time" };
  }

  if (step.kind === "ready_to_complete") {
    return { label: "All stops done", tone: "on-time" };
  }

  // The alert already names the missed window and shows the delay.
  if (step.kind === "late") {
    return null;
  }

  return {
    label: loadStatusLabels[detailLoadStatus(delivery)],
    tone: badgeTone(step),
  };
}

/** The shared status, from the load's own stops and request. */
function detailLoadStatus(delivery: DeliveryDetail) {
  const stops = delivery.stops.toSorted(
    (first, second) => first.position - second.position
  );

  return loadStatus({
    currentRequest: delivery.currentRequest,
    nextStop: stops.find((stop) => !isStopComplete(stop)) ?? null,
    status: delivery.status,
    stopProgress: {
      completed: stops.filter((stop) => isStopComplete(stop)).length,
      total: stops.length,
    },
  });
}

function badgeTone(step: NextStep): StatusTone {
  switch (step.kind) {
    case "late": {
      return "late";
    }

    case "to_stop": {
      return step.tone;
    }

    case "needs_driver": {
      if (step.lateByMs !== null) {
        return "late";
      }

      return step.tone === "at-risk" ? "at-risk" : "neutral";
    }

    case "awaiting_driver": {
      return step.lateByMs === null ? "neutral" : "late";
    }

    case "on_site": {
      return "on-time";
    }

    default: {
      return "neutral";
    }
  }
}

/**
 * Where the load stands, in one short line under its name: what is happening
 * now, then what matters about it. The button beside it does the next thing.
 */
export function loadStatusLine(
  delivery: DeliveryDetail,
  step: NextStep,
  now: number
): string {
  switch (step.kind) {
    case "plan_route": {
      return "No stops yet";
    }

    case "needs_driver": {
      return join("No driver yet", pickupPart(step.pickup, step));
    }

    case "awaiting_driver": {
      const request = delivery.currentRequest;

      const driver = request
        ? requestDriverName(request, delivery.rosterDriver)
        : "the driver";

      return join(
        `Waiting for ${driver} to accept`,
        pickupPart(step.pickup, { lateByMs: step.lateByMs, startsInMs: null })
      );
    }

    case "to_stop": {
      return toStopLine(step);
    }

    case "late": {
      return lateLine(delivery, step);
    }

    case "on_site": {
      const { stop, number } = step.next;

      return join(
        `At ${stopTitle(stop, number)} since ${stopClock(step.arrivedAt, stop)}`,
        formatCompactDuration(now - Date.parse(step.arrivedAt))
      );
    }

    case "ready_to_complete": {
      return "All stops done · ready to complete";
    }

    case "delivered": {
      return deliveredLine(step.last);
    }

    default: {
      return "Cancelled";
    }
  }
}

/** "No driver yet · pickup at Houston Yard was due 3h ago". */
function join(...parts: (string | null)[]) {
  return parts.filter(Boolean).join(" · ");
}

/** "pickup at Houston Yard opens in 3h", or how long ago it was due. */
function pickupPart(
  pickup: NumberedStop | null,
  timing: { lateByMs: number | null; startsInMs: number | null }
) {
  if (!pickup) {
    return null;
  }

  const where = `${stopKind(pickup.stop).toLowerCase()} at ${stopTitle(pickup.stop, pickup.number)}`;

  if (timing.lateByMs !== null) {
    return `${where} was due ${formatCompactDuration(timing.lateByMs)} ago`;
  }

  return timing.startsInMs === null
    ? null
    : `${where} opens in ${formatCompactDuration(timing.startsInMs)}`;
}

function toStopLine(step: Extract<NextStep, { kind: "to_stop" }>) {
  const { stop, number } = step.next;
  const where = `${stopKind(stop).toLowerCase()} at ${stopTitle(stop, number)}`;

  if (step.etaAt) {
    return join(
      `On the way to the ${where}`,
      `ETA ${stopClock(step.etaAt, stop)}`
    );
  }

  return join(
    `Next is the ${where}`,
    step.startsInMs === null
      ? null
      : `opens in ${formatCompactDuration(step.startsInMs)}`
  );
}

function lateLine(
  delivery: DeliveryDetail,
  step: Extract<NextStep, { kind: "late" }>
) {
  const { stop, number } = step.next;
  const notice = delivery.lastCustomerNotice;

  return join(
    `${stopKind(stop)} at ${stopTitle(stop, number)} is ${formatCompactDuration(step.lateByMs)} late`,
    step.etaAt ? `new ETA ${stopClock(step.etaAt, stop)}` : null,
    notice !== null && notice.stopId === stop.id
      ? `customer told ${stopClock(notice.sentAt, stop)}`
      : "customer not told"
  );
}

/** "Delivered Dec 1, 4:42 AM · 55m inside the window". */
function deliveredLine(last: NumberedStop | null) {
  const arrivedAt = last?.stop.arrivedAt ?? null;

  if (!(last && arrivedAt)) {
    return "Delivered";
  }

  const { stop } = last;
  const arrived = Date.parse(arrivedAt);
  const timing = appointmentTiming(stop, arrived);
  let against: string | null = null;

  if (timing?.tone === "on_time" && stop.appointmentEnd) {
    against = `${formatCompactDuration(Date.parse(stop.appointmentEnd) - arrived)} inside the window`;
  } else if (timing) {
    against = timing.label.toLowerCase();
  }

  return join(
    `Delivered ${stopDay(arrivedAt, stop)}, ${stopClock(arrivedAt, stop)}`,
    against
  );
}
