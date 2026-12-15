import type {
  DeliveryActivityEventInsert,
  DeliveryStop,
  StopVisitInsert,
} from "@/core/database/schemas";
import {
  stopLabelFor,
  stopVisitActivityId,
} from "@/deliveries/activity/activity-event";
import { GEOFENCE_THRESHOLDS } from "@/geofences/geofence.thresholds";

import { offsetByMinutes } from "./seeded-graph";
import type { TrailKeyframe } from "./tracking-trails";

export type SeededSessionTrail = {
  sessionId: string;
  organizationId: string;
  deliveryId: string;
  stops: DeliveryStop[];
  keyframes: TrailKeyframe[];
  startedAt: Date;
  /** The last fix; the trail ends here even if the truck is still parked. */
  lastFixAt: Date;
};

const DWELL_MINUTES = GEOFENCE_THRESHOLDS.arrivalDwellMs / 60_000;

function atStop(keyframe: TrailKeyframe, stop: DeliveryStop) {
  return (
    keyframe.latitude === stop.latitude && keyframe.longitude === stop.longitude
  );
}

/**
 * The visits the geofence engine records for a seeded trail: wherever the
 * trail waits at a stop's position for at least the arrival dwell, within
 * the session. A wait still under way at the last fix stays open. The seed
 * marks these sessions evaluated, so the engine does not record them again.
 */
export function seededStopVisits(trail: SeededSessionTrail): StopVisitInsert[] {
  const visits: StopVisitInsert[] = [];

  for (const [index, arrival] of trail.keyframes.entries()) {
    const departure = trail.keyframes[index + 1];
    const stop = trail.stops.find((candidate) => atStop(arrival, candidate));

    if (!(departure && stop && atStop(departure, stop))) {
      continue;
    }

    const enteredAt =
      arrival.at < trail.startedAt ? trail.startedAt : arrival.at;

    const stillThere = departure.at >= trail.lastFixAt;
    const lastInsideAt = stillThere ? trail.lastFixAt : departure.at;

    if (
      lastInsideAt.getTime() - enteredAt.getTime() <
      GEOFENCE_THRESHOLDS.arrivalDwellMs
    ) {
      continue;
    }

    visits.push({
      organizationId: trail.organizationId,
      deliveryId: trail.deliveryId,
      sessionId: trail.sessionId,
      stopId: stop.id,
      customerLocationId: stop.customerLocationId,
      enteredAt,
      confirmedAt: offsetByMinutes(enteredAt, DWELL_MINUTES),
      lastInsideAt,
      exitedAt: stillThere ? null : lastInsideAt,
    });
  }

  return visits;
}

/** The activity entry the engine writes for each confirmed visit. */
export function stopVisitActivity(
  visit: StopVisitInsert & { id: string },
  stops: DeliveryStop[]
): DeliveryActivityEventInsert[] {
  const stop = stops.find((candidate) => candidate.id === visit.stopId);

  if (!stop) {
    return [];
  }

  return [
    {
      id: stopVisitActivityId(visit.id),
      deliveryId: visit.deliveryId,
      occurredAt: visit.enteredAt,
      actorId: null,
      details: {
        kind: "stop_visit",
        visitId: visit.id,
        stopId: stop.id,
        stopLabel: stopLabelFor(stop),
        enteredAt: visit.enteredAt.toISOString(),
      },
    },
  ];
}

/** Completed loads whose stop times the engine recorded (automatic arrivals are on by default). */
export const DETECTED_PROGRESS_LOADS = new Set(["CRF-10302", "CRF-10303"]);

export type DetectedMilestone = {
  stopId: string;
  milestone: "arrival" | "departure";
  visitId: string;
};

/**
 * The stop times a seeded visit accounts for: an arrival at the visit's
 * entry and a departure at its exit, where the trail's taps match them.
 */
export function detectedMilestones(
  visit: StopVisitInsert & { id: string },
  stops: DeliveryStop[]
): DetectedMilestone[] {
  const stop = stops.find((candidate) => candidate.id === visit.stopId);

  if (!stop) {
    return [];
  }

  const matches: DetectedMilestone[] = [];

  if (stop.arrivedAt?.getTime() === visit.enteredAt.getTime()) {
    matches.push({ stopId: stop.id, milestone: "arrival", visitId: visit.id });
  }

  if (
    visit.exitedAt &&
    stop.departedAt?.getTime() === visit.exitedAt.getTime()
  ) {
    matches.push({
      stopId: stop.id,
      milestone: "departure",
      visitId: visit.id,
    });
  }

  return matches;
}
