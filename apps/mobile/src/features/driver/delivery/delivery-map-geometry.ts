import type {
  DriverDeliveriesControllerPathResponse,
  DriverDeliveryDetailResponseDtoOutput,
} from "@roadvant/api-client";

import { TRACKING_GAP_MS } from "../tracking/tracking-indicator";

type DriverStop = DriverDeliveryDetailResponseDtoOutput["stops"][number];
type PathPoint = DriverDeliveriesControllerPathResponse["data"][number];
type Position = [longitude: number, latitude: number];
type LocalPoint = { latitude: number; longitude: number };

export type StopMarkerState = "done" | "current" | "upcoming";

/** Stops that could be placed, in plan order, with their progress state. */
export function placedStops(stops: DriverStop[]) {
  const currentIndex = stops.findIndex((stop) => !stop.departedAt);

  return stops.flatMap((stop, index) => {
    if (!stop.coordinates) {
      return [];
    }

    let state: StopMarkerState = "upcoming";

    if (stop.departedAt) {
      state = "done";
    } else if (index === currentIndex) {
      state = "current";
    }

    const position: Position = [
      stop.coordinates.longitude,
      stop.coordinates.latitude,
    ];

    return [
      {
        stop,
        number: index + 1,
        state,
        position,
      },
    ];
  });
}

/**
 * The recorded breadcrumb as separate segments. A new session or a silence
 * longer than the gap threshold starts a new segment, so the map never draws
 * a straight line across time the phone did not record. Unsynced local points
 * continue the latest segment.
 */
export function breadcrumbSegments(
  serverPoints: PathPoint[],
  localPoints: LocalPoint[]
): Position[][] {
  const segments: Position[][] = [];
  let previous: PathPoint | null = null;

  for (const point of serverPoints) {
    const startsSegment =
      !previous ||
      previous.sessionId !== point.sessionId ||
      Date.parse(point.capturedAt) - Date.parse(previous.capturedAt) >
        TRACKING_GAP_MS;

    if (startsSegment) {
      segments.push([]);
    }

    segments.at(-1)?.push([point.longitude, point.latitude]);
    previous = point;
  }

  if (localPoints.length > 0) {
    if (segments.length === 0) {
      segments.push([]);
    }

    for (const point of localPoints) {
      segments.at(-1)?.push([point.longitude, point.latitude]);
    }
  }

  return segments.filter((segment) => segment.length > 1);
}

/** The latest known position: the last unsynced fix, else the last uploaded one. */
export function lastKnownPosition(
  serverPoints: PathPoint[],
  localPoints: LocalPoint[]
): Position | null {
  const point = localPoints.at(-1) ?? serverPoints.at(-1);

  return point ? [point.longitude, point.latitude] : null;
}

/** West, south, east, north around every position; null when there are none. */
export function boundsOf(
  positions: Position[]
): [west: number, south: number, east: number, north: number] | null {
  const [first, ...rest] = positions;

  if (!first) {
    return null;
  }

  let [west, south] = first;
  let [east, north] = first;

  for (const [longitude, latitude] of rest) {
    west = Math.min(west, longitude);
    east = Math.max(east, longitude);
    south = Math.min(south, latitude);
    north = Math.max(north, latitude);
  }

  return [west, south, east, north];
}

/**
 * The area the map frames: every placed stop, every recorded segment and the
 * latest position, which is drawn even when it is a lone fix with no segment.
 */
export function deliveryMapBounds(
  stops: DriverStop[],
  serverPoints: PathPoint[],
  localPoints: LocalPoint[]
) {
  const position = lastKnownPosition(serverPoints, localPoints);

  return boundsOf([
    ...placedStops(stops).map((marker) => marker.position),
    ...breadcrumbSegments(serverPoints, localPoints).flat(),
    ...(position ? [position] : []),
  ]);
}
