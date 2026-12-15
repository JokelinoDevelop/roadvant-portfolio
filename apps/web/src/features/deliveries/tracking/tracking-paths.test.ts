import { describe, expect, it } from "vitest";

import { mergeTrackingPages, segmentTrackingPaths } from "./tracking-paths";
import type { TrackingPathPoint, TrackingPoint } from "./tracking-paths";

const start = Date.parse("2026-11-01T08:00:00.000Z");

function sample(
  secondsAfterStart: number,
  overrides: Partial<TrackingPathPoint> = {}
): TrackingPathPoint {
  return {
    sessionId: "session-a",
    driverId: "driver-a",
    sequence: secondsAfterStart,
    capturedAt: new Date(start + secondsAfterStart * 1000).toISOString(),
    latitude: 41.99 + secondsAfterStart / 10_000,
    longitude: 21.43,
    ...overrides,
  };
}

function pathLengths(points: TrackingPathPoint[]) {
  return segmentTrackingPaths(points).map((path) => path.coordinates.length);
}

describe(segmentTrackingPaths, () => {
  it("connects a gap of exactly 180 seconds and breaks a longer one", () => {
    expect(pathLengths([sample(0), sample(180)])).toStrictEqual([2]);
    expect(pathLengths([sample(0), sample(181)])).toStrictEqual([]);

    expect(
      pathLengths([sample(0), sample(60), sample(242), sample(300)])
    ).toStrictEqual([2, 2]);
  });

  it("never connects across sessions or drivers, even when samples are close", () => {
    expect(
      pathLengths([
        sample(0),
        sample(30, { sessionId: "session-b", driverId: "driver-b" }),
        sample(60),
      ])
    ).toStrictEqual([2]);

    expect(
      segmentTrackingPaths([
        sample(0),
        sample(30, { sessionId: "session-b" }),
        sample(60, { sessionId: "session-b" }),
      ]).map((path) => path.sessionId)
    ).toStrictEqual(["session-b"]);

    expect(
      pathLengths([sample(0), sample(30, { driverId: "driver-b" })])
    ).toStrictEqual([]);
  });

  it("draws no line for a single sample and keeps identical stationary samples", () => {
    expect(pathLengths([sample(0)])).toStrictEqual([]);

    const parked = { latitude: 41.99, longitude: 21.43 };

    expect(
      segmentTrackingPaths([sample(0, parked), sample(60, parked)])
    ).toStrictEqual([
      {
        sessionId: "session-a",
        coordinates: [
          [21.43, 41.99],
          [21.43, 41.99],
        ],
      },
    ]);
  });

  it("orders delayed uploads by capture time before measuring gaps", () => {
    // Arrival order 0, 240, 120: sorted, every gap is 120 s.
    expect(
      pathLengths([sample(0), sample(240), sample(120, { sequence: 2 })])
    ).toStrictEqual([3]);
  });
});

describe(mergeTrackingPages, () => {
  function point(sessionId: string, sequence: number): TrackingPoint {
    return {
      id: `${sessionId}-${sequence}`,
      sessionId,
      sequence,
      capturedAt: new Date(start + sequence * 60_000).toISOString(),
      latitude: 41.99,
      longitude: 21.43,
      accuracy: null,
    };
  }

  it("drops points repeated across overlapping pages but keeps equal sequences from other sessions", () => {
    const merged = mergeTrackingPages([
      [point("a", 0), point("a", 1)],
      [point("a", 1), point("b", 1)],
    ]);

    expect(merged.map((item) => item.id)).toStrictEqual(["a-0", "a-1", "b-1"]);
  });
});
