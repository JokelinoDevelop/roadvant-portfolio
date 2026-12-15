import type { DeliveryDetail, DeliveryStop } from "../deliveries.types";
import { sortAndNumberStopsByPosition } from "../stops/stop-format";
import type { TrackingPath, TrackingPoint } from "./tracking-paths";
import type { TrackingSession } from "./tracking-session-list";

type Position = [longitude: number, latitude: number];

export type StopMarkerState = "done" | "current" | "upcoming";

export type PlacedStop = {
  stop: DeliveryStop;
  number: number;
  state: StopMarkerState;
  position: Position;
};

/**
 * Stops that could be placed, numbered in plan order with their progress
 * state. Mirrors the driver app: the first stop not yet departed is current.
 * Unplaced stops keep their number so the remaining markers match the plan.
 */
export function placedStops(stops: DeliveryStop[]): PlacedStop[] {
  const ordered = sortAndNumberStopsByPosition(stops);
  const currentStop = ordered.find(({ stop }) => !stop.departedAt);

  return ordered.flatMap(({ stop, number }) => {
    if (!stop.coordinates) {
      return [];
    }

    let state: StopMarkerState = "upcoming";

    if (stop.departedAt) {
      state = "done";
    } else if (stop.id === currentStop?.stop.id) {
      state = "current";
    }

    const position: Position = [
      stop.coordinates.longitude,
      stop.coordinates.latitude,
    ];

    return [{ stop, number, state, position }];
  });
}

/** The most recently captured point; a saved sample, not a live position. */
export function lastRecordedPoint(points: TrackingPoint[]) {
  let latest: TrackingPoint | null = null;

  for (const point of points) {
    if (
      !latest ||
      Date.parse(point.capturedAt) > Date.parse(latest.capturedAt)
    ) {
      latest = point;
    }
  }

  return latest;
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
 * The area the map frames, as in the driver app: every placed stop, every
 * connected path and the last recorded position (drawn even when it is a lone
 * sample with no path).
 */
export function trackingMapBounds(
  stops: PlacedStop[],
  paths: Pick<TrackingPath, "coordinates">[],
  lastPoint: Pick<TrackingPoint, "longitude" | "latitude"> | null
) {
  const positions: Position[] = [
    ...stops.map((marker) => marker.position),
    ...paths.flatMap((path) => path.coordinates),
  ];

  if (lastPoint) {
    positions.push([lastPoint.longitude, lastPoint.latitude]);
  }

  return boundsOf(positions);
}

/** Matches the path break: a longer silence from an open session is a gap. */
export const STALE_POSITION_MS = 3 * 60_000;

export type TrackingStatus = {
  tone: "live" | "warning" | "neutral";
  label: string;
  description: string;
};

/**
 * The broker-facing tracking status, derived from the delivery and its server
 * sessions. An open session means the driver has not stopped tracking; it does
 * not prove the phone is still uploading, so a silent session reads as a gap.
 */
export function trackingStatus(
  deliveryStatus: DeliveryDetail["status"],
  sessions: TrackingSession[],
  lastCapturedAt: string | null,
  now: number
): TrackingStatus | null {
  const hasOpenSession = sessions.some((session) => !session.endedAt);

  if (deliveryStatus === "completed") {
    return {
      tone: "neutral",
      label: "Delivered",
      description: "Tracking ended when the load was completed.",
    };
  }

  if (deliveryStatus !== "active") {
    return sessions.length > 0
      ? {
          tone: "neutral",
          label: "Tracking ended",
          description: "No driver is assigned to this load right now.",
        }
      : null;
  }

  if (hasOpenSession) {
    const silentForMs = lastCapturedAt
      ? now - Date.parse(lastCapturedAt)
      : Number.POSITIVE_INFINITY;

    return silentForMs > STALE_POSITION_MS
      ? {
          tone: "warning",
          label: "No recent location",
          description:
            "The driver hasn't stopped tracking, but no new location has arrived. The phone may be offline; saved locations upload when it reconnects.",
        }
      : {
          tone: "live",
          label: "Tracking on",
          description:
            "The driver's phone saves a location about once a minute. This page refreshes every minute.",
        };
  }

  if (sessions.length > 0) {
    return {
      tone: "neutral",
      label: "Tracking paused",
      description:
        "The driver stopped tracking. Locations resume if they turn it back on.",
    };
  }

  return {
    tone: "neutral",
    label: "Not started",
    description: "The driver hasn't started this load yet.",
  };
}

/** "just now", "4 min ago", "2 h ago" — coarse on purpose; the exact time is shown beside it. */
export function formatAgo(capturedAt: string, now: number) {
  const minutes = Math.floor((now - Date.parse(capturedAt)) / 60_000);

  if (minutes < 1) {
    return "just now";
  }

  if (minutes < 60) {
    return `${minutes} min ago`;
  }

  const hours = Math.floor(minutes / 60);

  return hours < 48 ? `${hours} h ago` : `${Math.floor(hours / 24)} days ago`;
}
