import type { PublicTrackingControllerGetResponse } from "@roadvant/api-client";

export type PublicTracking = PublicTrackingControllerGetResponse;

export type PublicStop = PublicTracking["stops"][number];

/**
 * Where a shared shipment stands, derived only from what the public link
 * returns. There is no arrival estimate on this surface, so "late" means a
 * stop's window closed before the truck reached it, never a prediction.
 */
export type TrackingProgress =
  | {
      phase: "planned";
      status: "draft" | "awaiting_driver";
      nextStop: PublicStop | null;
    }
  | { phase: "cancelled" }
  | {
      phase: "delivered";
      finalStop: PublicStop | null;
      /** When the last stop was finished: its departure, else its arrival. */
      deliveredAt: string | null;
      /** Null when the final arrival or window is unknown. */
      arrivedLate: boolean | null;
    }
  | { phase: "at-stop"; stop: PublicStop; arrivedLate: boolean }
  /** Running, but the truck has not left any stop yet. */
  | { phase: "awaiting-pickup"; nextStop: PublicStop | null }
  /** Between a stop the truck has left and the next one. */
  | { phase: "on-the-way"; nextStop: PublicStop | null }
  | {
      phase: "late";
      nextStop: PublicStop;
      windowEnd: string;
      /** `to-pickup` while no stop has been left yet: a late pickup. */
      leg: TrackingLeg;
    };

/** Whether the truck is still to collect the shipment or carrying it. */
export type TrackingLeg = "to-pickup" | "on-the-road";

/**
 * Reads the progress against `generatedAt`, the server's clock when it
 * answered, so the server-rendered page and the hydrated one agree and the
 * state moves on with each refresh.
 */
export function describeTrackingProgress(
  tracking: PublicTracking
): TrackingProgress {
  const { status, stops, generatedAt } = tracking;

  if (status === "cancelled") {
    return { phase: "cancelled" };
  }

  const nextStop = stops.find((stop) => stop.arrivedAt === null) ?? null;

  if (status === "draft" || status === "awaiting_driver") {
    return { nextStop, phase: "planned", status };
  }

  if (status === "completed") {
    const finalStop = stops.at(-1) ?? null;

    return {
      arrivedLate: finalStop ? arrivedAfterWindow(finalStop) : null,
      deliveredAt: finalStop?.departedAt ?? finalStop?.arrivedAt ?? null,
      finalStop,
      phase: "delivered",
    };
  }

  const stopInProgress = stops.find(
    (stop) => stop.arrivedAt !== null && stop.departedAt === null
  );

  if (stopInProgress) {
    return {
      arrivedLate: arrivedAfterWindow(stopInProgress) === true,
      phase: "at-stop",
      stop: stopInProgress,
    };
  }

  const leg = describeLeg(tracking);
  const windowEnd = nextStop?.appointmentEnd;

  if (
    nextStop &&
    windowEnd &&
    Date.parse(windowEnd) < Date.parse(generatedAt)
  ) {
    return { leg, nextStop, phase: "late", windowEnd };
  }

  if (leg === "to-pickup") {
    return { nextStop, phase: "awaiting-pickup" };
  }

  return { nextStop, phase: "on-the-way" };
}

/**
 * The shipment is on the road once the truck has left every pickup; until
 * then it is still collecting it, even between two pickups.
 */
export function describeLeg(tracking: PublicTracking): TrackingLeg {
  return tracking.stops.every(
    (stop) => stop.type !== "pickup" || stop.departedAt !== null
  )
    ? "on-the-road"
    : "to-pickup";
}

function arrivedAfterWindow(stop: PublicStop) {
  if (!stop.arrivedAt || !stop.appointmentEnd) {
    return null;
  }

  return Date.parse(stop.arrivedAt) > Date.parse(stop.appointmentEnd);
}

/**
 * The one stage the header, the journey and the card all show, so they
 * cannot disagree. Null while the load is not running (being planned or
 * cancelled).
 */
export type TrackingStage =
  | "awaiting-pickup"
  | "at-pickup"
  | "on-the-road"
  | "at-delivery"
  | "delivered";

export function describeTrackingStage(
  progress: TrackingProgress
): TrackingStage | null {
  switch (progress.phase) {
    case "delivered": {
      return "delivered";
    }

    case "at-stop": {
      return progress.stop.type === "pickup" ? "at-pickup" : "at-delivery";
    }

    case "awaiting-pickup": {
      return "awaiting-pickup";
    }

    case "on-the-way": {
      return "on-the-road";
    }

    case "late": {
      return progress.leg === "to-pickup" ? "awaiting-pickup" : "on-the-road";
    }

    default: {
      return null;
    }
  }
}

/** The three steps a shipper follows: picked up, on the road, delivered. */
export type JourneyStepState = "done" | "current" | "upcoming";

export type JourneyProgress = {
  pickedUp: JourneyStepState;
  onTheRoad: JourneyStepState;
  delivered: JourneyStepState;
  /** When the last pickup left, once every pickup has. */
  pickedUpAt: string | null;
};

const journeyByStage: Record<
  TrackingStage | "not-running",
  Omit<JourneyProgress, "pickedUpAt">
> = {
  "at-delivery": { delivered: "current", onTheRoad: "done", pickedUp: "done" },
  "at-pickup": {
    delivered: "upcoming",
    onTheRoad: "upcoming",
    pickedUp: "current",
  },
  "awaiting-pickup": {
    delivered: "upcoming",
    onTheRoad: "upcoming",
    pickedUp: "current",
  },
  delivered: { delivered: "done", onTheRoad: "done", pickedUp: "done" },
  "not-running": {
    delivered: "upcoming",
    onTheRoad: "upcoming",
    pickedUp: "upcoming",
  },
  "on-the-road": {
    delivered: "upcoming",
    onTheRoad: "current",
    pickedUp: "done",
  },
};

/**
 * The three steps, read from the stage: picked up once every pickup has been
 * left, on the road until the truck reaches a delivery stop, delivered once
 * the load is completed.
 */
export function describeJourney(
  tracking: PublicTracking,
  progress: TrackingProgress
): JourneyProgress {
  const pickups = tracking.stops.filter((stop) => stop.type === "pickup");

  const allPickedUp =
    pickups.length > 0 && pickups.every((stop) => stop.departedAt !== null);

  return {
    ...journeyByStage[describeTrackingStage(progress) ?? "not-running"],
    pickedUpAt: allPickedUp ? (pickups.at(-1)?.departedAt ?? null) : null,
  };
}
