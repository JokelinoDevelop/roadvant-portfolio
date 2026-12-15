import { haversineMeters } from "@roadvant/shared/geo-distance";
import { describe, expect, it } from "vitest";

import { summarizeTripMovement } from "./trip-movement";
import type { MovementSample } from "./trip-movement";

const start = Date.parse("2026-11-01T08:00:00.000Z");

/** One degree of latitude is about 111.2 km anywhere on Earth. */
const METERS_PER_LATITUDE_DEGREE = 111_195;

type SampleSpec = {
  minute: number;
  /** Meters north of the origin. */
  north: number;
  accuracy?: number | null;
  sessionId?: string;
};

function sample({
  minute,
  north,
  accuracy = 10,
  sessionId = "session-1",
}: SampleSpec): MovementSample {
  return {
    sessionId,
    capturedAt: new Date(start + minute * 60_000),
    latitude: 41 + north / METERS_PER_LATITUDE_DEGREE,
    longitude: 21,
    accuracy,
  };
}

/** One sample a minute moving north at 1 km per minute (60 km/h). */
function driving(fromMinute: number, toMinute: number, offsetMeters = 0) {
  return Array.from({ length: toMinute - fromMinute + 1 }, (_, index) =>
    sample({
      minute: fromMinute + index,
      north: offsetMeters + index * 1000,
    })
  );
}

describe(haversineMeters, () => {
  it("matches a known distance (Skopje to Ohrid, about 111 km as the crow flies)", () => {
    const meters = haversineMeters(
      { latitude: 41.9981, longitude: 21.4254 },
      { latitude: 41.1231, longitude: 20.8016 }
    );

    expect(meters / 1000).toBeCloseTo(110.7, 0);
  });
});

describe(summarizeTripMovement, () => {
  it("returns zeros and no coverage without samples", () => {
    expect(summarizeTripMovement([])).toStrictEqual({
      distanceMeters: 0,
      drivingMs: 0,
      stoppedMs: 0,
      untrackedMs: 0,
      stopPeriodCount: 0,
      usedSampleCount: 0,
      discardedSampleCount: 0,
      firstCapturedAt: null,
      lastCapturedAt: null,
    });
  });

  it("reports coverage but no distance or time for a single sample", () => {
    const only = sample({ minute: 0, north: 0 });
    const movement = summarizeTripMovement([only]);

    expect(movement).toMatchObject({
      distanceMeters: 0,
      drivingMs: 0,
      stoppedMs: 0,
      usedSampleCount: 1,
      firstCapturedAt: only.capturedAt,
      lastCapturedAt: only.capturedAt,
    });
  });

  it("sums driving distance and time between consecutive samples", () => {
    const movement = summarizeTripMovement(driving(0, 10));

    expect(movement.distanceMeters).toBeCloseTo(10_000, -1);
    expect(movement.drivingMs).toBe(10 * 60_000);
    expect(movement.stoppedMs).toBe(0);
  });

  it("ignores samples with poor reported accuracy but keeps unknown accuracy", () => {
    const route = driving(0, 4);

    // A vague fix 5 km off the road would otherwise add about 10 km.
    route.splice(2, 0, {
      ...sample({ minute: 2, north: 2000, accuracy: 250 }),
      longitude: 21.06,
    });

    route.push(sample({ minute: 5, north: 5000, accuracy: null }));

    const movement = summarizeTripMovement(route);

    expect(movement.discardedSampleCount).toBe(1);
    expect(movement.usedSampleCount).toBe(6);
    expect(movement.distanceMeters).toBeCloseTo(5000, -1);
  });

  it("drops an isolated impossible jump, including at either end", () => {
    const spike = (minute: number) => ({
      // 50 km away within one minute: 3000 km/h.
      ...sample({ minute, north: minute * 1000 }),
      longitude: 21.6,
    });

    const route = [
      spike(0),
      ...driving(1, 3, 1000),
      spike(4),
      ...driving(5, 7, 5000),
      spike(8),
    ];

    const movement = summarizeTripMovement(route);

    expect(movement.discardedSampleCount).toBe(3);
    expect(movement.distanceMeters).toBeCloseTo(6000, -1);
    expect(movement.firstCapturedAt).toStrictEqual(new Date(start + 60_000));
    expect(movement.lastCapturedAt).toStrictEqual(new Date(start + 7 * 60_000));
  });

  it("counts a halt of five minutes within 150 m as stopped, without jitter distance", () => {
    const halt = [0, 1, 2, 3, 4, 5].map((offset) =>
      // Jitters up to 80 m around the halt point.
      sample({ minute: 5 + offset, north: 5000 + (offset % 2) * 80 })
    );

    const movement = summarizeTripMovement([
      ...driving(0, 4),
      ...halt,
      ...driving(11, 15, 6000),
    ]);

    expect(movement.stopPeriodCount).toBe(1);
    expect(movement.stoppedMs).toBe(5 * 60_000);
    // Driving 0→4 (4 km), into the halt (1 km), out of its last fix 80 m
    // north (920 m), then 11→15 (4 km).
    expect(movement.drivingMs).toBe(4 * 60_000 + 60_000 + 60_000 + 4 * 60_000);
    expect(movement.distanceMeters).toBeCloseTo(9920, -1);
  });

  it("treats a shorter halt as driving", () => {
    const halt = [0, 1, 2, 3].map((offset) =>
      sample({ minute: 5 + offset, north: 5000 })
    );

    const movement = summarizeTripMovement([
      ...driving(0, 4),
      ...halt,
      ...driving(9, 10, 6000),
    ]);

    expect(movement.stopPeriodCount).toBe(0);
    expect(movement.stoppedMs).toBe(0);
    expect(movement.drivingMs).toBe(10 * 60_000);
  });

  it("counts a silence while moving as untracked, keeping its straight-line distance", () => {
    // The phone was offline for 30 minutes while the truck covered 30 km.
    const movement = summarizeTripMovement([
      ...driving(0, 5),
      ...driving(35, 40, 35_000),
    ]);

    expect(movement.untrackedMs).toBe(30 * 60_000);
    expect(movement.drivingMs).toBe(10 * 60_000);
    expect(movement.distanceMeters).toBeCloseTo(40_000, -2);
  });

  it("counts a silence without displacement as stopped (parked phone saved nothing)", () => {
    const movement = summarizeTripMovement([
      ...driving(0, 5),
      sample({ minute: 125, north: 5050 }),
      ...driving(126, 128, 6050),
    ]);

    expect(movement.stopPeriodCount).toBe(1);
    expect(movement.stoppedMs).toBe(120 * 60_000);
    expect(movement.untrackedMs).toBe(0);
  });

  it("measures each session separately and leaves the time between them out", () => {
    const first = driving(0, 5);

    const second = driving(60, 65, 100_000).map((point) => ({
      ...point,
      sessionId: "session-2",
    }));

    const movement = summarizeTripMovement([...first, ...second]);

    expect(movement.drivingMs).toBe(10 * 60_000);
    expect(movement.untrackedMs).toBe(0);
    // The 95 km between the sessions' ends is not travelled distance.
    expect(movement.distanceMeters).toBeCloseTo(10_000, -1);
    expect(movement.firstCapturedAt).toStrictEqual(new Date(start));

    expect(movement.lastCapturedAt).toStrictEqual(
      new Date(start + 65 * 60_000)
    );
  });
});
