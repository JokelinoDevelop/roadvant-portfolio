import { describe, expect, it } from "vitest";

import { toCoarseCoordinate, toPublicTracking } from "./public-tracking.mapper";
import type { PublicTrackingSnapshot } from "./public-tracking.mapper";

const now = new Date("2026-11-01T12:10:00.000Z");

function snapshot(
  overrides: Partial<PublicTrackingSnapshot> = {}
): PublicTrackingSnapshot {
  const stop = {
    type: "pickup" as const,
    city: "Skopje",
    region: "Skopje Region",
    timeZone: "Europe/Skopje",
    appointmentStart: null,
    appointmentEnd: null,
    arrivedAt: null,
    departedAt: null,
    latitude: 41.99731,
    longitude: 21.42803,
  };

  return {
    organizationName: "Acme Freight",
    customerReference: "PO-7",
    status: "active",
    stops: [
      stop,
      { ...stop, type: "dropoff", latitude: 41.12, longitude: 20.8 },
    ],
    latestPoint: {
      latitude: 41.5551,
      longitude: 21.1449,
      capturedAt: new Date("2026-11-01T12:07:30.000Z"),
    },
    liveEtaAt: null,
    toldEtaAt: null,
    contactPhone: null,
    contactEmail: null,
    ...overrides,
  };
}

describe(toCoarseCoordinate, () => {
  it("rounds to about a kilometre", () => {
    expect(toCoarseCoordinate(41.99731)).toBe(42);
    expect(toCoarseCoordinate(-21.42803)).toBe(-21.43);
  });
});

describe(toPublicTracking, () => {
  it("coarsens the position and stop coordinates and reports the age", () => {
    const view = toPublicTracking(snapshot(), now);

    expect(view.position).toStrictEqual({
      latitude: 41.56,
      longitude: 21.14,
      ageSeconds: 150,
    });

    expect(view.routeLine).toStrictEqual([
      { latitude: 42, longitude: 21.43 },
      { latitude: 41.12, longitude: 20.8 },
    ]);
  });

  it("shows no position once the delivery is no longer active", () => {
    expect(
      toPublicTracking(snapshot({ status: "completed" }), now).position
    ).toBeNull();
  });

  it("omits the route line unless two stops have coordinates", () => {
    const [first] = snapshot().stops;

    expect(
      toPublicTracking(snapshot({ stops: first ? [first] : [] }), now).routeLine
    ).toStrictEqual([]);
  });

  it("never reports a negative age for a point newer than the clock", () => {
    const view = toPublicTracking(
      snapshot({
        latestPoint: {
          latitude: 1,
          longitude: 1,
          capturedAt: new Date(now.getTime() + 5000),
        },
      }),
      now
    );

    expect(view.position?.ageSeconds).toBe(0);
  });

  it("copies only allow-listed stop fields", () => {
    const [stop] = toPublicTracking(snapshot(), now).stops;

    expect(Object.keys(stop ?? {}).toSorted()).toStrictEqual([
      "appointmentEnd",
      "appointmentStart",
      "arrivedAt",
      "city",
      "departedAt",
      "region",
      "timeZone",
      "type",
    ]);
  });
});
