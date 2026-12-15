import { describe, expect, it } from "vitest";

import { offRouteMinutes, offRouteSinceAfter } from "./off-route";

const START = Date.parse("2026-11-17T08:00:00.000Z");

function at(minute: number, routeDistanceMeters: number | null) {
  return { capturedAt: new Date(START + minute * 60_000), routeDistanceMeters };
}

describe(offRouteSinceAfter, () => {
  it("starts at the first point beyond the corridor and keeps that start", () => {
    const since = offRouteSinceAfter(null, [
      at(0, 500),
      at(1, 9000),
      at(2, 12_000),
    ]);

    expect(since).toStrictEqual(new Date(START + 60_000));

    expect(offRouteSinceAfter(since, [at(3, 15_000)])).toStrictEqual(since);
  });

  it("ends when the truck is back inside or there is no current route", () => {
    const since = new Date(START);

    expect(offRouteSinceAfter(since, [at(5, 7999)])).toBeNull();
    expect(offRouteSinceAfter(since, [at(5, null)])).toBeNull();
  });
});

describe(offRouteMinutes, () => {
  const since = new Date(START);

  it("shows nothing before ten minutes off route by the latest position", () => {
    expect(offRouteMinutes(since, new Date(START + 9 * 60_000))).toBeNull();
    expect(offRouteMinutes(null, new Date(START + 60 * 60_000))).toBeNull();
  });

  it("counts whole minutes to the latest position", () => {
    expect(offRouteMinutes(since, new Date(START + 25.5 * 60_000))).toBe(25);
  });
});
