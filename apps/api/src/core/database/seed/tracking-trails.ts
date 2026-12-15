import { geographyFromGeoJson } from "@/core/database/geography";
import type { DeliveryStop } from "@/core/database/schemas";

import {
  greatCircleMeters,
  ROAD_FACTOR,
  SEED_TRUCK_SPEED_MPS,
} from "./builders/routes";
import { offsetByMinutes } from "./seeded-graph";

export type TrailKeyframe = { at: Date; latitude: number; longitude: number };

export type TrailPoint = {
  sequence: number;
  capturedAt: Date;
  latitude: number;
  longitude: number;
  accuracy: number;
};

/** Where the truck was half an hour before its first stop: about 30 km away. */
const APPROACH_OFFSET_DEGREES = 0.2;
const APPROACH_MINUTES = 30;

/** A stop's coordinates; throws for a stop the geocoder never placed. */
export function stopPosition(stop: DeliveryStop) {
  if (stop.latitude === null || stop.longitude === null) {
    throw new Error(`Seeded stop ${stop.id} has no coordinates to track`);
  }

  return { latitude: stop.latitude, longitude: stop.longitude };
}

/**
 * The truck's path from the stop taps: it approaches the first stop, waits at
 * each stop between arrival and departure, then heads for the next stop and
 * would reach it at its appointment. A trail is only as long as the taps.
 */
export function stopKeyframes(stops: DeliveryStop[]): TrailKeyframe[] {
  const keyframes: TrailKeyframe[] = [];

  for (const stop of stops) {
    const position = stopPosition(stop);

    if (stop.arrivedAt) {
      if (keyframes.length === 0) {
        keyframes.push({
          at: offsetByMinutes(stop.arrivedAt, -APPROACH_MINUTES),
          latitude: position.latitude - APPROACH_OFFSET_DEGREES,
          longitude: position.longitude - APPROACH_OFFSET_DEGREES,
        });
      }

      keyframes.push(
        { at: stop.arrivedAt, ...position },
        { at: stop.departedAt ?? stop.arrivedAt, ...position }
      );
    } else if (stop.appointmentStart) {
      keyframes.push({ at: stop.appointmentStart, ...position });
      break;
    }
  }

  return keyframes;
}

/** Share of a leg the road bows away from the straight line at its middle, at most. */
const ROAD_BEND = 0.06;
/** Smaller bends along the way, as a share of the leg. */
const ROAD_WIGGLE = 0.012;
/** How far the pace swings around the average: 0 is constant, below 1 never stops. */
const PACE_SWING = 0.35;
/** About one slowdown (a grade, a town, traffic) per this many kilometres. */
const KM_PER_PACE_CYCLE = 120;

/** A repeatable number in [-1, 1] for a leg, from its endpoints. */
function legSign(from: TrailKeyframe, to: TrailKeyframe) {
  const value =
    Math.sin(from.latitude * 12.9898 + to.longitude * 78.233) * 43_758.5453;

  return (value - Math.floor(value)) * 2 - 1;
}

/**
 * Where a truck driving from `from` to `to` is after `progress` (0–1) of the
 * leg's time: the pace swings around the average, so equal times cover
 * unequal distances, and the road bows gently to one side of the straight
 * line with a few smaller bends. Both effects vanish at the endpoints, so
 * stops and waits stay exactly where the keyframes put them.
 */
function alongRoad(from: TrailKeyframe, to: TrailKeyframe, progress: number) {
  const north = to.latitude - from.latitude;
  const eastScale = Math.cos((from.latitude * Math.PI) / 180);
  const east = (to.longitude - from.longitude) * eastScale;
  const length = Math.hypot(north, east);

  if (length === 0) {
    return { latitude: from.latitude, longitude: from.longitude };
  }

  const cycles = Math.max(1, Math.round((length * 111) / KM_PER_PACE_CYCLE));

  // Monotonic: the derivative 1 - swing·cos(…) stays above zero.
  const covered =
    progress -
    (PACE_SWING / (2 * Math.PI * cycles)) *
      Math.sin(2 * Math.PI * cycles * progress);

  const sign = legSign(from, to);

  const offset =
    length *
    (ROAD_BEND * sign * Math.sin(Math.PI * covered) +
      ROAD_WIGGLE * Math.sin(3 * Math.PI * covered));

  // Unit vector to the left of the direction of travel.
  const leftNorth = east / length;
  const leftEast = -north / length;

  return {
    latitude: from.latitude + north * covered + leftNorth * offset,
    longitude:
      from.longitude + (east * covered + leftEast * offset) / eastScale,
  };
}

function positionAt(keyframes: TrailKeyframe[], at: Date) {
  const time = at.getTime();
  const next = keyframes.findIndex((keyframe) => keyframe.at.getTime() >= time);
  const after = keyframes[next];
  const before = keyframes[next - 1];

  if (!after) {
    const last = keyframes.at(-1);

    if (!last) {
      throw new Error("A seeded trail needs at least one keyframe");
    }

    return last;
  }

  if (!before) {
    return after;
  }

  const span = after.at.getTime() - before.at.getTime();
  const progress = span === 0 ? 1 : (time - before.at.getTime()) / span;

  return alongRoad(before, after, progress);
}

/**
 * GPS fixes every `intervalMinutes` from `from`, and one at `to`, along the
 * keyframes (see `alongRoad`), with a little deterministic wander so a
 * parked truck still looks like GPS.
 */
export function trailPoints(
  keyframes: TrailKeyframe[],
  from: Date,
  to: Date,
  intervalMinutes: number
): TrailPoint[] {
  const times: Date[] = [];

  for (let at = from; at < to; at = offsetByMinutes(at, intervalMinutes)) {
    times.push(at);
  }

  times.push(to);

  return times.map((capturedAt, sequence) => {
    const position = positionAt(keyframes, capturedAt);

    return {
      sequence,
      capturedAt,
      latitude: position.latitude + Math.sin(sequence * 1.7) * 0.0003,
      longitude: position.longitude + Math.cos(sequence * 1.3) * 0.0003,
      accuracy: 5 + (sequence % 4) * 4,
    };
  });
}

/** Degrees beside the truck the seeded leg route runs: about 17 km. */
const OFF_ROUTE_SIDE_DEGREES = 0.15;

/**
 * A leg route the truck has left, standing in for the routing service's
 * road: it starts beside the truck's latest fix (perpendicular to the way to
 * the stop) and ends at the stop, so the truck is well outside the corridor.
 */
export function strayedLegRoute(
  point: TrailPoint,
  stop: DeliveryStop,
  offRouteMinutes: number
) {
  const target = stopPosition(stop);
  const north = target.latitude - point.latitude;
  const east = target.longitude - point.longitude;
  const length = Math.hypot(north, east) || 1;

  const start = {
    latitude: point.latitude + (east / length) * OFF_ROUTE_SIDE_DEGREES,
    longitude: point.longitude - (north / length) * OFF_ROUTE_SIDE_DEGREES,
  };

  return {
    routePath: geographyFromGeoJson({
      type: "LineString",
      coordinates: [
        [start.longitude, start.latitude],
        [target.longitude, target.latitude],
      ],
    }),
    routePathStopId: stop.id,
    routeOffSince: offsetByMinutes(point.capturedAt, -offRouteMinutes),
  };
}

/** A routed estimate from a fix to a stop, standing in for the routing service. */
export function remainingRoute(point: TrailPoint, stop: DeliveryStop) {
  const target = stopPosition(stop);
  const meters = Math.round(greatCircleMeters(point, target) * ROAD_FACTOR);

  return {
    remainingDistanceMeters: meters,
    remainingDurationSeconds: Math.round(meters / SEED_TRUCK_SPEED_MPS),
    remainingStopId: stop.id,
    remainingStopLatitude: target.latitude,
    remainingStopLongitude: target.longitude,
    remainingPointAt: point.capturedAt,
  };
}
