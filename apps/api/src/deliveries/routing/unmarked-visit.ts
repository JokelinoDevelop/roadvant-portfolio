import { haversineMeters } from "@roadvant/shared/geo-distance";

import {
  reliableSamples,
  STOP_RADIUS_METERS,
  stopPeriods,
} from "../tracking/trip-summary/trip-movement";
import type { MovementSample } from "../tracking/trip-summary/trip-movement";

/** How far past a stop the driver must be before progress looks behind. */
export const UNMARKED_VISIT_DEPARTURE_METERS = 1000;

export type Position = { latitude: number; longitude: number };

/** True when the latest sample is far enough from `stop` to have left it. */
export function isFarFromStop(latest: Position, stop: Position) {
  return haversineMeters(latest, stop) > UNMARKED_VISIT_DEPARTURE_METERS;
}

/**
 * Whether the driver dwelt at `stop` (a stop period, as the trip summary
 * counts visits) and has since driven more than
 * {@link UNMARKED_VISIT_DEPARTURE_METERS} away. Callers only ask while the
 * stop is not marked arrived, so a yes means the driver's taps are behind.
 *
 * `samples` must belong to one session, in capture order.
 */
export function hasUnmarkedVisit(samples: MovementSample[], stop: Position) {
  const reliable = reliableSamples(samples);
  const latest = reliable.at(-1);

  if (!(latest && isFarFromStop(latest, stop))) {
    return false;
  }

  return stopPeriods(reliable).some(([first]) => {
    const anchor = reliable[first];

    return (
      anchor !== undefined &&
      haversineMeters(anchor, stop) <= STOP_RADIUS_METERS
    );
  });
}
