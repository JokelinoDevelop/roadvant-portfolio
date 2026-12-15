import type { StopNodeState } from "@/components/app/stop-node";

import type { DeliveryDetail, DeliveryStop } from "../../deliveries.types";
import { isStopComplete } from "../../stops/stop-format";
import type { NextStep, NumberedStop } from "../next-step/next-step";

export type LoadStopRow =
  | {
      kind: "stop";
      key: string;
      stop: NumberedStop;
      state: StopNodeState;
      /** The truck has left it, so the rail below is solid. */
      travelled: boolean;
    }
  /** The drive to a stop: finished, under way (the truck is on it), or planned. */
  | {
      kind: "leg";
      key: string;
      to: NumberedStop;
      progress: "done" | "current" | "planned";
      late: boolean;
    };

/** The load's stops in plan order with the drive to each one between them. */
export function buildLoadStops(
  delivery: Pick<DeliveryDetail, "status">,
  ordered: NumberedStop[],
  step: NextStep
): LoadStopRow[] {
  const open =
    delivery.status !== "completed" && delivery.status !== "cancelled";

  return ordered.flatMap((numbered, index): LoadStopRow[] => {
    const { stop } = numbered;
    const previous = ordered[index - 1]?.stop;

    const row: LoadStopRow = {
      kind: "stop",
      key: `stop:${stop.id}`,
      state: stopState(stop, step),
      stop: numbered,
      travelled: stop.departedAt !== null,
    };

    if (!previous) {
      return [row];
    }

    const progress = legProgress(previous, stop, open);

    return [
      {
        kind: "leg",
        key: `leg:${stop.id}`,
        late: progress === "current" && step.kind === "late",
        progress,
        to: numbered,
      },
      row,
    ];
  });
}

function legProgress(from: DeliveryStop, to: DeliveryStop, open: boolean) {
  if (!from.departedAt) {
    return "planned";
  }

  if (to.arrivedAt) {
    return "done";
  }

  // Between a departure and the next arrival the truck is on the road.
  return open ? "current" : "planned";
}

function stopState(stop: DeliveryStop, step: NextStep): StopNodeState {
  if (isStopComplete(stop)) {
    return "done";
  }

  const isNext =
    "next" in step
      ? step.next.stop.id === stop.id
      : "pickup" in step && step.pickup?.stop.id === stop.id;

  if (!isNext) {
    return stop.arrivedAt ? "next" : "upcoming";
  }

  if (
    step.kind === "late" ||
    (step.kind === "needs_driver" && step.lateByMs !== null)
  ) {
    return "late";
  }

  if (
    (step.kind === "to_stop" || step.kind === "needs_driver") &&
    step.tone === "at-risk"
  ) {
    return "at-risk";
  }

  return "next";
}
