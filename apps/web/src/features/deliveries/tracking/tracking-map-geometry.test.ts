import { describe, expect, it } from "vitest";

import type { DeliveryStop } from "../deliveries.types";
import {
  lastRecordedPoint,
  placedStops,
  trackingMapBounds,
  trackingStatus,
} from "./tracking-map-geometry";
import type { TrackingPoint } from "./tracking-paths";
import type { TrackingSession } from "./tracking-session-list";

const now = Date.parse("2026-11-10T12:00:00.000Z");

function stop(overrides: Partial<DeliveryStop>): DeliveryStop {
  return {
    id: "stop",
    position: 0,
    type: "pickup",
    locationName: null,
    street: null,
    city: null,
    region: null,
    postalCode: null,
    country: null,
    timeZone: "UTC",
    appointmentStart: null,
    appointmentEnd: null,
    instructions: null,
    customerLocationId: null,
    arrivalArea: null,
    arrivalSource: null,
    departureSource: null,
    arrivalFarFromStopAt: null,
    visitedOutOfOrderAt: null,
    coordinates: { latitude: 41, longitude: 21 },
    arrivedAt: null,
    departedAt: null,
    legDistanceMeters: null,
    ...overrides,
  };
}

function point(id: string, capturedAt: string, longitude = 21): TrackingPoint {
  return {
    id,
    sessionId: "session",
    sequence: 0,
    capturedAt,
    latitude: 41,
    longitude,
    accuracy: null,
  };
}

function session(endedAt: string | null): TrackingSession {
  return {
    id: "session",
    requestId: "request",
    driver: { id: "driver", name: "Ana", email: "ana@example.test" },
    startedAt: "2026-11-10T11:00:00.000Z",
    endedAt,
    endReason: endedAt ? "driver_stop" : null,
  };
}

describe(placedStops, () => {
  it("numbers stops by plan position, keeps numbers past unplaced stops, and marks progress", () => {
    const markers = placedStops([
      stop({ id: "c", position: 2 }),
      stop({ id: "a", position: 0, departedAt: "2026-11-10T10:00:00.000Z" }),
      stop({ id: "b", position: 1, coordinates: null }),
    ]);

    expect(
      markers.map(({ stop: { id }, number, state }) => [id, number, state])
    ).toStrictEqual([
      ["a", 1, "done"],
      // "b" cannot be placed but is still the current stop, so "c" waits.
      ["c", 3, "upcoming"],
    ]);
  });
});

describe(trackingMapBounds, () => {
  it("frames stops, connected paths and a lone last position", () => {
    expect(
      trackingMapBounds(
        placedStops([stop({ coordinates: { latitude: 40, longitude: 20 } })]),
        [
          {
            coordinates: [
              [22, 42],
              [23, 43],
            ],
          },
        ],
        point("lone", "2026-11-10T11:59:00.000Z", 25)
      )
    ).toStrictEqual([20, 40, 25, 43]);

    expect(trackingMapBounds([], [], null)).toBeNull();
  });
});

describe(lastRecordedPoint, () => {
  it("picks the latest capture regardless of page order", () => {
    expect(
      lastRecordedPoint([
        point("late", "2026-11-10T11:58:00.000Z"),
        point("early", "2026-11-10T11:00:00.000Z"),
      ])?.id
    ).toBe("late");
  });
});

describe(trackingStatus, () => {
  it("reads an open session with a recent fix as on, and a silent one as a gap", () => {
    expect(
      trackingStatus("active", [session(null)], "2026-11-10T11:58:00.000Z", now)
        ?.tone
    ).toBe("live");

    expect(
      trackingStatus("active", [session(null)], "2026-11-10T11:50:00.000Z", now)
    ).toMatchObject({ tone: "warning" });

    expect(trackingStatus("active", [session(null)], null, now)?.tone).toBe(
      "warning"
    );
  });

  it("distinguishes paused, not started and completed deliveries", () => {
    const ended = session("2026-11-10T11:30:00.000Z");

    expect(trackingStatus("active", [ended], null, now)?.label).toBe(
      "Tracking paused"
    );

    expect(trackingStatus("active", [], null, now)?.label).toBe("Not started");

    expect(trackingStatus("completed", [ended], null, now)?.label).toBe(
      "Delivered"
    );

    expect(trackingStatus("awaiting_driver", [], null, now)).toBeNull();
  });
});
