import { describe, expect, it } from "vitest";

import type { LocalTrackingSession } from "./storage/tracking-store-schema";
import { trackingIndicator, TRACKING_GAP_MS } from "./tracking-indicator";

const startedAt = Date.parse("2026-11-10T10:00:00.000Z");

const session = (
  overrides: Partial<LocalTrackingSession> = {}
): LocalTrackingSession => ({
  id: "session",
  accountId: "account",
  installationId: "installation",
  requestId: "request",
  clientStartedAt: startedAt,
  serverStartedAt: startedAt,
  collecting: true,
  nextSequence: 0,
  lastCapturedAt: startedAt,
  stoppedAt: null,
  stopCommandId: null,
  stopReason: null,
  stopAcknowledged: false,
  warning: null,
  rejectedPoints: 0,
  ...overrides,
});

const input = {
  pendingPoints: 0,
  serverSessionOpen: true,
  deliveryInProgress: true,
  now: startedAt + 60_000,
};

describe(trackingIndicator, () => {
  it("reports recording with the upload backlog", () => {
    expect(
      trackingIndicator({ ...input, localSession: session() })
    ).toStrictEqual({ tone: "live", label: "Sharing location" });

    expect(
      trackingIndicator({ ...input, localSession: session(), pendingPoints: 4 })
    ).toStrictEqual({ tone: "live", label: "Sharing location · 4 to send" });
  });

  it("flags a gap when fixes stop arriving or collection failed", () => {
    expect(
      trackingIndicator({
        ...input,
        localSession: session(),
        now: startedAt + TRACKING_GAP_MS + 1,
      })?.tone
    ).toBe("warning");

    expect(
      trackingIndicator({
        ...input,
        localSession: session({ warning: "native_failure" }),
      })?.label
    ).toMatch(/^Location gap/u);
  });

  it("shows a local stop still waiting for the server", () => {
    expect(
      trackingIndicator({
        ...input,
        localSession: session({ stoppedAt: startedAt + 30_000 }),
      })
    ).toStrictEqual({ tone: "warning", label: "Stopped · still sending" });
  });

  it("explains a server session held by another phone", () => {
    expect(trackingIndicator({ ...input, localSession: null })?.label).toBe(
      "Recording on another phone"
    );
  });

  it("says a started delivery is not recording, and is silent before start", () => {
    const paused = { ...input, localSession: null, serverSessionOpen: false };

    expect(trackingIndicator(paused)?.label).toBe("Not recording");

    expect(
      trackingIndicator({ ...paused, deliveryInProgress: false })
    ).toBeNull();
  });

  it("tells the driver why recording stopped when the phone, not the driver, ended it", () => {
    const closed = (overrides: Partial<LocalTrackingSession>) =>
      trackingIndicator({
        ...input,
        serverSessionOpen: false,
        localSession: session({
          collecting: false,
          stoppedAt: startedAt + 30_000,
          stopAcknowledged: true,
          ...overrides,
        }),
      });

    expect(closed({ stopReason: "permission_loss" })).toMatchObject({
      tone: "warning",
      label: "Stopped · location permission",
    });

    expect(closed({ stopReason: "collection_failure" })?.tone).toBe("warning");

    expect(closed({ stopReason: "driver_stop", rejectedPoints: 2 })?.tone).toBe(
      "warning"
    );

    expect(closed({ stopReason: "driver_stop" })?.label).toBe("Not recording");
  });
});
