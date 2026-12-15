import { describe, expect, it } from "vitest";

import {
  driverMessageReceivedNotification,
  locationLostNotification,
  requestDecisionNotification,
  runningLateNotification,
} from "./notification-events";

const delivery = { deliveryId: "delivery-1", loadNumber: "L-100" };

describe("notification dedupe keys", () => {
  it("notifies running late once per stop, and again for a later stop", () => {
    const firstStop = { ...delivery, stopId: "stop-1", stopLabel: "Acme" };

    expect(runningLateNotification(firstStop).dedupeKey).toBe(
      runningLateNotification({ ...firstStop, stopLabel: "Renamed" }).dedupeKey
    );

    expect(runningLateNotification(firstStop).dedupeKey).not.toBe(
      runningLateNotification({ ...firstStop, stopId: "stop-2" }).dedupeKey
    );
  });

  it("notifies a new silence after the phone reported again, not a continuing one", () => {
    const silence = locationLostNotification({
      ...delivery,
      lastSignalAt: new Date("2026-11-16T10:00:00Z"),
    });

    expect(
      locationLostNotification({
        ...delivery,
        lastSignalAt: new Date("2026-11-16T10:00:00Z"),
      }).dedupeKey
    ).toBe(silence.dedupeKey);

    expect(
      locationLostNotification({
        ...delivery,
        lastSignalAt: new Date("2026-11-16T11:30:00Z"),
      }).dedupeKey
    ).not.toBe(silence.dedupeKey);
  });

  it("keeps an acceptance and a decline of the same request apart", () => {
    const request = {
      ...delivery,
      requestId: "request-1",
      driverEmail: "driver@example.com",
      driverName: null,
    };

    const accepted = requestDecisionNotification("accepted", request);
    const declined = requestDecisionNotification("declined", request);

    expect(accepted.kind).toBe("request_accepted");
    expect(declined.kind).toBe("request_declined");
    expect(accepted.dedupeKey).not.toBe(declined.dedupeKey);
  });

  it("collapses a burst of broker messages on one thread into one driver notification", () => {
    const thread = { ...delivery, requestId: "request-1" };

    const keyAt = (time: string) =>
      driverMessageReceivedNotification({ ...thread, sentAt: new Date(time) })
        .dedupeKey;

    expect(keyAt("2026-11-16T10:00:05Z")).toBe(keyAt("2026-11-16T10:01:50Z"));

    expect(keyAt("2026-11-16T10:00:05Z")).not.toBe(
      keyAt("2026-11-16T10:02:05Z")
    );
  });
});
