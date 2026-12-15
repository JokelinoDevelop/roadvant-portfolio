import { describe, expect, it } from "vitest";

import {
  approachStart,
  distanceMeters,
  legMinutes,
  positionAlongLane,
} from "./lane-path";
import { createSimClock } from "./sim-clock";

const memphis = { latitude: 35.1495, longitude: -90.049 };
const indianapolis = { latitude: 39.7684, longitude: -86.1581 };

describe("lane path", () => {
  it("measures a degree of latitude as about 111 km", () => {
    expect(
      distanceMeters(
        { latitude: 40, longitude: -90 },
        { latitude: 41, longitude: -90 }
      )
    ).toBeCloseTo(111_195, -2);
  });

  it("drives a lane at a plausible truck pace", () => {
    // About 740 km by road at 55 mph: a working day's drive, not minutes or days.
    const hours = legMinutes(memphis, indianapolis, 55) / 60;

    expect(hours).toBeGreaterThan(7.5);
    expect(hours).toBeLessThan(9.5);
  });

  it("starts and ends exactly at the stops however the road bends", () => {
    expect(positionAlongLane(memphis, indianapolis, 0, 1)).toStrictEqual(
      memphis
    );

    const end = positionAlongLane(memphis, indianapolis, 1, -1);

    expect(end.latitude).toBeCloseTo(indianapolis.latitude, 9);
    expect(end.longitude).toBeCloseTo(indianapolis.longitude, 9);
  });

  it("bows the road away from the straight line between stops", () => {
    const straight = positionAlongLane(memphis, indianapolis, 0.5, 0);
    const bowed = positionAlongLane(memphis, indianapolis, 0.5, 1);
    const sideways = distanceMeters(straight, bowed);

    // A gentle bend: kilometres off the line on a 500 km lane, not tens.
    expect(sideways).toBeGreaterThan(5000);
    expect(sideways).toBeLessThan(40_000);
  });

  it("moves forward along the lane as progress grows", () => {
    const progressOrder = [0.1, 0.4, 0.7, 0.95].map((progress) =>
      distanceMeters(
        memphis,
        positionAlongLane(memphis, indianapolis, progress, 0.6)
      )
    );

    expect(progressOrder).toStrictEqual(
      progressOrder.toSorted((a, b) => a - b)
    );
  });

  it("starts an untracked truck behind the pickup, away from the drop", () => {
    const start = approachStart(memphis, indianapolis, 60_000);

    expect(distanceMeters(start, indianapolis)).toBeGreaterThan(
      distanceMeters(memphis, indianapolis)
    );

    // 60 km of road is about 50 km in a straight line.
    expect(distanceMeters(start, memphis)).toBeCloseTo(50_000, -3);
  });
});

describe("simulation clock", () => {
  const startedAt = new Date("2026-11-25T15:00:00.000Z");

  it("plays one simulated minute per real second at speed 60", () => {
    const clock = createSimClock(startedAt, 60);

    expect(clock.realAt(90).toISOString()).toBe("2026-11-25T15:01:30.000Z");
    expect(clock.simAt(90).toISOString()).toBe("2026-11-25T16:30:00.000Z");
  });

  it("finds the minute that has just happened at a real instant", () => {
    const clock = createSimClock(startedAt, 60);

    expect(clock.minuteAt(clock.realAt(42))).toBe(42);
    expect(clock.minuteAt(new Date(clock.realAt(42).getTime() + 999))).toBe(42);
  });

  it("refuses a speed that would stop or reverse time", () => {
    expect(() => createSimClock(startedAt, 0)).toThrow(
      "speed must be above zero"
    );
  });
});
