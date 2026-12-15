import type { TrackingPointsResponseDtoOutput } from "@roadvant/api-client";

export type TrackingPoint = TrackingPointsResponseDtoOutput["data"][number];

/**
 * Samples farther apart than three target intervals (one per minute) are
 * not connected: the path between them is unknown. Exactly 180 s connects.
 */
export const MAX_CONNECTED_GAP_MS = 180_000;

export type TrackingPathPoint = Pick<
  TrackingPoint,
  "sessionId" | "sequence" | "capturedAt" | "latitude" | "longitude"
> & { driverId: string };

export type TrackingPath = {
  sessionId: string;
  coordinates: [longitude: number, latitude: number][];
};

/**
 * Combines cursor pages into one list. Keyset pages of one pass should not
 * overlap; points are still identified by session and phone-allocated
 * sequence (the server's own uniqueness rule), keeping the first copy.
 */
export function mergeTrackingPages(pages: TrackingPoint[][]) {
  const pointsByIdentity = new Map<string, TrackingPoint>();

  for (const point of pages.flat()) {
    const identity = `${point.sessionId}:${point.sequence}`;

    if (!pointsByIdentity.has(identity)) {
      pointsByIdentity.set(identity, point);
    }
  }

  return [...pointsByIdentity.values()];
}

function byCaptureOrder(left: TrackingPathPoint, right: TrackingPathPoint) {
  return (
    Date.parse(left.capturedAt) - Date.parse(right.capturedAt) ||
    left.sequence - right.sequence
  );
}

function continuesPath(previous: TrackingPathPoint, next: TrackingPathPoint) {
  return (
    previous.sessionId === next.sessionId &&
    previous.driverId === next.driverId &&
    Date.parse(next.capturedAt) - Date.parse(previous.capturedAt) <=
      MAX_CONNECTED_GAP_MS
  );
}

/**
 * Splits recorded samples into approximate straight-line paths. A path never
 * crosses sessions, drivers, or gaps longer than {@link MAX_CONNECTED_GAP_MS};
 * isolated samples produce no path and are shown only as dots.
 */
export function segmentTrackingPaths(points: TrackingPathPoint[]) {
  const ordered = points.toSorted(
    (left, right) =>
      left.sessionId.localeCompare(right.sessionId) ||
      byCaptureOrder(left, right)
  );

  const paths: TrackingPath[] = [];
  let run: TrackingPathPoint[] = [];

  const closeRun = () => {
    const [first] = run;

    if (first && run.length > 1) {
      paths.push({
        sessionId: first.sessionId,
        coordinates: run.map((point) => [point.longitude, point.latitude]),
      });
    }
  };

  for (const point of ordered) {
    const previous = run.at(-1);

    if (previous && !continuesPath(previous, point)) {
      closeRun();
      run = [];
    }

    run.push(point);
  }

  closeRun();

  return paths;
}
