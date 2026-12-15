import { describe, expect, it } from "vitest";

import { phoneMotion } from "./phone-motion";
import type { MotionFix } from "./phone-motion";

const LATITUDE = 41.9981;
const LONGITUDE = 21.4254;
// About 1 m of latitude.
const METER = 1 / 111_320;

function fix(
  seconds: number,
  northMeters: number,
  speed: number | null
): MotionFix {
  return {
    timestamp: seconds * 1000,
    latitude: LATITUDE + northMeters * METER,
    longitude: LONGITUDE,
    speed,
  };
}

describe(phoneMotion, () => {
  it("is moving at once when the newest fix is fast", () => {
    expect(phoneMotion([fix(0, 0, 12)], 0)).toBe("moving");
  });

  it("is stationary once the phone has held its place for 50 seconds", () => {
    expect(
      phoneMotion([fix(0, 0, 0.4), fix(30, 5, 0.2), fix(55, 12, 0)], 55_000)
    ).toBe("stationary");
  });

  it("counts a parked phone that sends no new fix as holding its place", () => {
    // iOS sends nothing while the phone does not move.
    expect(phoneMotion([fix(0, 0, null)], 60_000)).toBe("stationary");
    expect(phoneMotion([fix(0, 0, null)], 20_000)).toBe("unknown");
  });

  it("does not trust a zero speed the distance contradicts", () => {
    // Android reports 0 for fixes without a speed, even on the highway.
    expect(
      phoneMotion([fix(0, 0, 0), fix(30, 900, 0), fix(60, 1800, 0)], 60_000)
    ).toBe("moving");
  });

  it("does not count a red light after driving as stopped", () => {
    const drive = [fix(0, 0, 25), fix(20, 500, 25), fix(40, 1000, 0)];

    expect(phoneMotion(drive, 70_000)).toBe("moving");
    expect(phoneMotion(drive, 105_000)).toBe("stationary");
  });

  it("is unknown with nothing recent to go on", () => {
    expect(phoneMotion([], 0)).toBe("unknown");
    expect(phoneMotion([fix(0, 0, 0)], 6 * 60_000)).toBe("unknown");
  });
});
