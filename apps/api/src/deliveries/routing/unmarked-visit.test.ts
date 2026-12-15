import { describe, expect, it } from "vitest";

import type { MovementSample } from "../tracking/trip-summary/trip-movement";
import { hasUnmarkedVisit } from "./unmarked-visit";

const stop = { latitude: 41.5, longitude: -88.13 };
const start = new Date("2026-11-10T12:00:00Z").getTime();

function sample(minute: number, latitude: number): MovementSample {
  return {
    sessionId: "session-1",
    capturedAt: new Date(start + minute * 60_000),
    latitude,
    longitude: stop.longitude,
    accuracy: 5,
  };
}

/** About 2.2 km north of the stop. */
const farAway = stop.latitude + 0.02;

describe(hasUnmarkedVisit, () => {
  it("is true after a dwell at the stop followed by a drive beyond 1 km", () => {
    expect(
      hasUnmarkedVisit(
        [
          sample(0, stop.latitude),
          sample(7, stop.latitude),
          sample(15, farAway),
        ],
        stop
      )
    ).toBeTruthy();
  });

  it("is false while the driver is still within 1 km", () => {
    expect(
      hasUnmarkedVisit(
        [
          sample(0, stop.latitude),
          sample(7, stop.latitude),
          sample(15, stop.latitude + 0.005),
        ],
        stop
      )
    ).toBeFalsy();
  });

  it("is false for a drive-by that never stopped there", () => {
    expect(
      hasUnmarkedVisit(
        [
          sample(0, stop.latitude - 0.01),
          sample(1, stop.latitude),
          sample(2, farAway),
        ],
        stop
      )
    ).toBeFalsy();
  });

  it("is false when the driver never came near the stop", () => {
    expect(
      hasUnmarkedVisit([sample(0, farAway), sample(10, farAway + 0.01)], stop)
    ).toBeFalsy();
  });
});
