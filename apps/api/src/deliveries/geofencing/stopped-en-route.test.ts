import { describe, expect, it } from "vitest";

import { stationaryPeriodAfter, stoppedEnRoute } from "./stopped-en-route";

const START = Date.parse("2026-11-17T08:00:00.000Z");
const LATITUDE = 41.9981;
const LONGITUDE = 21.4254;
// About 1 m of latitude.
const METER = 1 / 111_320;

function at(minute: number, northMeters: number, atPlace = false) {
  return {
    capturedAt: new Date(START + minute * 60_000),
    latitude: LATITUDE + northMeters * METER,
    longitude: LONGITUDE,
    atPlace,
  };
}

function minutes(count: number, northMeters: (minute: number) => number) {
  return Array.from({ length: count }, (_, minute) =>
    at(minute, northMeters(minute))
  );
}

describe(stationaryPeriodAfter, () => {
  it("keeps one stretch while the fixes jitter inside the stop radius", () => {
    const period = stationaryPeriodAfter(
      null,
      minutes(30, (minute) => (minute % 2 === 0 ? 40 : -60))
    );

    expect(period).toMatchObject({
      since: new Date(START),
      lastPointAt: new Date(START + 29 * 60_000),
    });
  });

  it("gives the same stretch when the points arrive over several pages", () => {
    const points = minutes(30, (minute) => (minute % 3) * 30);
    const firstPage = stationaryPeriodAfter(null, points.slice(0, 11));

    expect(stationaryPeriodAfter(firstPage, points.slice(11))).toStrictEqual(
      stationaryPeriodAfter(null, points)
    );
  });

  it("never lets a slow crawl last long enough to show", () => {
    // 0.3 m/s: 18 m a minute.
    const period = stationaryPeriodAfter(
      null,
      minutes(60, (minute) => minute * 18)
    );

    expect(stoppedEnRoute(period, START + 60 * 60_000)).toBeNull();
  });

  it("ends the stretch at a planned stop or company zone", () => {
    const parked = stationaryPeriodAfter(
      null,
      minutes(25, () => 0)
    );

    expect(stationaryPeriodAfter(parked, [at(25, 0, true)])).toBeNull();
  });

  it("starts over where the truck halts again after driving on", () => {
    const period = stationaryPeriodAfter(null, [
      ...minutes(25, () => 0),
      at(26, 2000),
      at(27, 2010),
    ]);

    expect(period).toMatchObject({
      since: new Date(START + 26 * 60_000),
      lastPointAt: new Date(START + 27 * 60_000),
    });
  });
});

describe(stoppedEnRoute, () => {
  const period = {
    since: new Date(START),
    latitude: LATITUDE,
    longitude: LONGITUDE,
    lastPointAt: new Date(START + 40 * 60_000),
  };

  it("shows a stretch past the minimum, measured to its last point", () => {
    expect(stoppedEnRoute(period, START + 45 * 60_000)).toMatchObject({
      since: new Date(START),
      minutes: 40,
    });
  });

  it("hides a short halt", () => {
    const shortHalt = { ...period, lastPointAt: new Date(START + 19 * 60_000) };

    expect(stoppedEnRoute(shortHalt, START + 20 * 60_000)).toBeNull();
  });

  it("hides the stretch once the phone has been silent too long to trust", () => {
    expect(stoppedEnRoute(period, START + 56 * 60_000)).toBeNull();
  });
});
