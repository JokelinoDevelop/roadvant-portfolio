import { describe, expect, it } from "vitest";

import type { DeliveryTrackingSession } from "@/core/database/schemas";

import {
  normalizeTrackingStop,
  normalizeTrackingTime,
  trackingCutoff,
  trackingTimeRejection,
} from "./tracking-time";
import { TrackingStopOutsideTimeBoundsException } from "./tracking.exceptions";

const session: DeliveryTrackingSession = {
  id: "session",
  organizationId: "org",
  deliveryId: "delivery",
  requestId: "request",
  driverId: "driver",
  installationId: "phone",
  serverStartedAt: new Date("2026-10-29T12:00:00.000Z"),
  clientStartedAt: new Date("2026-10-29T11:00:00.000Z"),
  endedAt: null,
  clientStoppedAt: null,
  endReason: null,
  stopReceivedAt: null,
  remainingDistanceMeters: null,
  remainingDurationSeconds: null,
  remainingStopId: null,
  remainingStopLatitude: null,
  remainingStopLongitude: null,
  remainingPointAt: null,
  unmarkedVisitStopId: null,
  unmarkedVisitPointAt: null,
  geofenceCursorSequence: null,
  geofenceRewindSequence: null,
  routePath: null,
  routePathStopId: null,
  routeOffSince: null,
  stationarySince: null,
  stationaryLatitude: null,
  stationaryLongitude: null,
  stationaryPointAt: null,
  lastWakeSentAt: null,
  lastPosition: null,
  lastPositionAt: null,
  receivedAt: new Date("2026-10-29T12:00:00.000Z"),
  updatedAt: new Date("2026-10-29T12:00:00.000Z"),
};

const receipt = new Date("2026-10-29T12:10:00.000Z");

describe("tracking timeline", () => {
  it("retains the start offset across long offline periods without expiring sessions", () => {
    expect(
      normalizeTrackingTime(session, "2027-10-29T11:01:00.000Z").toISOString()
    ).toBe("2027-10-29T12:01:00.000Z");

    expect(
      trackingTimeRejection(
        session,
        new Date("2027-10-29T12:01:00.000Z"),
        new Date("2027-10-30T12:00:00.000Z")
      )
    ).toBeNull();
  });

  it.each([
    ["2026-10-29T11:59:59.999Z", "before_start"],
    ["2026-10-29T12:00:00.000Z", null],
    ["2026-10-29T12:12:00.000Z", null],
    ["2026-10-29T12:12:00.001Z", "future_point"],
  ])("bounds normalized capture %s at receipt", (captured, expected) => {
    expect(trackingTimeRejection(session, new Date(captured), receipt)).toBe(
      expected
    );
  });

  it.each([
    ["2026-10-29T11:05:00.000Z", "2026-10-29T12:05:00.000Z"],
    ["2026-10-29T11:12:00.000Z", "2026-10-29T12:10:00.000Z"],
  ])("caps normalized stop %s at receipt", (client, expected) => {
    expect(normalizeTrackingStop(session, client, receipt).toISOString()).toBe(
      expected
    );
  });

  it.each(["2026-10-29T10:59:59.999Z", "2026-10-29T11:12:00.001Z"])(
    "rejects implausible local stop %s",
    (client) => {
      expect(() => normalizeTrackingStop(session, client, receipt)).toThrow(
        TrackingStopOutsideTimeBoundsException
      );
    }
  );

  it.each([
    [
      "2026-10-29T11:05:00.000Z",
      "2026-10-29T12:06:00.000Z",
      "2026-10-29T12:05:00.000Z",
    ],
    [
      "2026-10-29T11:06:00.000Z",
      "2026-10-29T12:05:00.000Z",
      "2026-10-29T12:05:00.000Z",
    ],
  ])(
    "uses the earlier local and server boundary",
    (local, server, expected) => {
      const closed = {
        ...session,
        clientStoppedAt: new Date(local),
        endedAt: new Date(server),
      };

      expect(new Date(trackingCutoff(closed)).toISOString()).toBe(expected);

      expect(
        trackingTimeRejection(closed, new Date(expected), receipt)
      ).toBeNull();

      expect(
        trackingTimeRejection(
          closed,
          new Date(new Date(expected).getTime() + 1),
          receipt
        )
      ).toBe("after_cutoff");
    }
  );
});
