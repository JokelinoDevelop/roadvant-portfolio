import { haversineMeters } from "@roadvant/shared/geo-distance";

import { GEOFENCE_THRESHOLDS } from "@/geofences/geofence.thresholds";

import { ATTENTION_THRESHOLDS } from "../delivery/delivery-attention.thresholds";
import { STOP_RADIUS_METERS } from "../tracking/trip-summary/trip-movement";
import type { ContainmentPoint } from "./containment.repository";

/**
 * Where the truck has stayed since `since`: within the stop radius of the
 * first point of the stretch (`latitude`/`longitude`), last seen there at
 * `lastPointAt`. The trip summary's stay-point rule, carried across pages.
 */
export type StationaryPeriod = {
  since: Date;
  latitude: number;
  longitude: number;
  lastPointAt: Date;
};

/** The stored columns of a stretch, all or nothing by the table's check constraint. */
type StationaryColumns = {
  stationarySince: Date | null;
  stationaryLatitude: number | null;
  stationaryLongitude: number | null;
  stationaryPointAt: Date | null;
};

/** The stretch stored on a tracking session, or null when there is none. */
export function stationaryPeriodOf(
  columns: StationaryColumns
): StationaryPeriod | null {
  const {
    stationarySince,
    stationaryLatitude,
    stationaryLongitude,
    stationaryPointAt,
  } = columns;

  if (
    !(stationarySince && stationaryPointAt) ||
    stationaryLatitude === null ||
    stationaryLongitude === null
  ) {
    return null;
  }

  return {
    since: stationarySince,
    latitude: stationaryLatitude,
    longitude: stationaryLongitude,
    lastPointAt: stationaryPointAt,
  };
}

type StationaryPoint = {
  capturedAt: Date;
  latitude: number;
  longitude: number;
  /** Inside the exit boundary of any of the delivery's stops or company zones. */
  atPlace: boolean;
};

/** A point as the stationary rule reads it. */
export function toStationaryPoint(point: ContainmentPoint): StationaryPoint {
  return {
    capturedAt: point.capturedAt,
    latitude: point.latitude,
    longitude: point.longitude,
    atPlace: point.insideExit.length > 0 || point.zoneInsideExit.length > 0,
  };
}

/**
 * Carries the current stationary stretch across `points` (accepted points,
 * in capture order). A point within the stop radius of the stretch's first
 * point extends it; one beyond starts a new stretch there; one at a stop or
 * company zone ends it, since waiting there is the visit's business (and
 * detention's), not "stopped en route". A silence with no displacement is
 * part of the stretch, as in the trip summary.
 */
export function stationaryPeriodAfter(
  period: StationaryPeriod | null,
  points: readonly StationaryPoint[]
): StationaryPeriod | null {
  let carried = period;

  for (const point of points) {
    if (point.atPlace) {
      carried = null;
      continue;
    }

    carried =
      carried && haversineMeters(carried, point) <= STOP_RADIUS_METERS
        ? { ...carried, lastPointAt: point.capturedAt }
        : {
            since: point.capturedAt,
            latitude: point.latitude,
            longitude: point.longitude,
            lastPointAt: point.capturedAt,
          };
  }

  return carried;
}

/** The same stretch, seen at the same last point. */
export function isSameStationaryPeriod(
  left: StationaryPeriod | null,
  right: StationaryPeriod | null
) {
  if (!(left && right)) {
    return left === right;
  }

  return (
    left.since.getTime() === right.since.getTime() &&
    left.lastPointAt.getTime() === right.lastPointAt.getTime() &&
    left.latitude === right.latitude &&
    left.longitude === right.longitude
  );
}

/**
 * What readers show: the stretch once it has lasted the minimum by its last
 * point, while that point is recent enough to trust; null otherwise (moving,
 * a short halt, or a silent phone, which is unknown rather than stopped).
 * Measured to the last point, so a silent phone does not make it grow.
 */
export function stoppedEnRoute(period: StationaryPeriod | null, nowMs: number) {
  if (!period) {
    return null;
  }

  const stoppedMs = period.lastPointAt.getTime() - period.since.getTime();
  const silentMs = nowMs - period.lastPointAt.getTime();

  if (
    stoppedMs < GEOFENCE_THRESHOLDS.stoppedEnRouteMinMs ||
    silentMs > ATTENTION_THRESHOLDS.locationQuietMs
  ) {
    return null;
  }

  return {
    since: period.since,
    minutes: Math.floor(stoppedMs / 60_000),
    latitude: period.latitude,
    longitude: period.longitude,
  };
}
