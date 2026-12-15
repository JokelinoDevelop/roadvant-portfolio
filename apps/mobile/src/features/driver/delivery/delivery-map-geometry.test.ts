import { describe, expect, it } from "vitest";

import { breadcrumbSegments, deliveryMapBounds } from "./delivery-map-geometry";

const at = (minutes: number) =>
  new Date(
    Date.parse("2026-11-10T10:00:00.000Z") + minutes * 60_000
  ).toISOString();

const point = (sessionId: string, minutes: number, latitude: number) => ({
  sessionId,
  capturedAt: at(minutes),
  latitude,
  longitude: -88,
});

describe(breadcrumbSegments, () => {
  it("breaks the path at a recording gap and at a new session", () => {
    const segments = breadcrumbSegments(
      [
        point("a", 0, 41),
        point("a", 1, 41.1),
        // Four silent minutes: not drawn as travel.
        point("a", 5, 41.5),
        point("a", 6, 41.6),
        point("b", 7, 41.7),
        point("b", 8, 41.8),
      ],
      []
    );

    expect(
      segments.map((segment) => segment.map(([, lat]) => lat))
    ).toStrictEqual([
      [41, 41.1],
      [41.5, 41.6],
      [41.7, 41.8],
    ]);
  });

  it("continues the latest segment with unsynced local points and drops lone points", () => {
    const segments = breadcrumbSegments(
      [point("a", 0, 41), point("a", 9, 41.9)],
      [{ latitude: 42, longitude: -88 }]
    );

    expect(
      segments.map((segment) => segment.map(([, lat]) => lat))
    ).toStrictEqual([[41.9, 42]]);
  });
});

describe(deliveryMapBounds, () => {
  it("frames a lone latest fix that has no drawable segment", () => {
    expect(deliveryMapBounds([], [point("a", 0, 41)], [])).toStrictEqual([
      -88, 41, -88, 41,
    ]);
  });
});
