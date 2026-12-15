import type { NotificationTaskPayload } from "expo-notifications";
import { describe, expect, it, vi } from "vitest";

import { handleTrackingWake, wakeSessionIdOf } from "./tracking-wake";
import type { TrackingWakeDeps } from "./tracking-wake";

const SESSION_ID = "00000000-0000-4000-8000-000000000001";
const OTHER_SESSION_ID = "00000000-0000-4000-8000-000000000002";

const wake: NotificationTaskPayload = {
  notification: null,
  data: {
    dataString: JSON.stringify({
      kind: "tracking_wake",
      sessionId: SESSION_ID,
    }),
  },
};

function deps(overrides: Partial<TrackingWakeDeps> = {}) {
  return {
    currentAccountId: () => "driver-1",
    collectorSession: () => ({ id: SESSION_ID, accountId: "driver-1" }),
    recover: vi.fn<() => Promise<void>>().mockResolvedValue(),
    captureFix: vi.fn<() => Promise<void>>().mockResolvedValue(),
    sync: vi.fn<() => Promise<void>>().mockResolvedValue(),
    ...overrides,
  };
}

describe(wakeSessionIdOf, () => {
  it("reads the session from Android's string, iOS's body and flat data", () => {
    expect(wakeSessionIdOf(wake)).toBe(SESSION_ID);

    expect(
      wakeSessionIdOf({
        notification: null,
        data: { body: { kind: "tracking_wake", sessionId: SESSION_ID } },
      })
    ).toBe(SESSION_ID);

    expect(
      wakeSessionIdOf({
        notification: null,
        data: { kind: "tracking_wake", sessionId: SESSION_ID },
      })
    ).toBe(SESSION_ID);
  });

  it("ignores ordinary pushes", () => {
    expect(
      wakeSessionIdOf({
        notification: null,
        data: { kind: "driver_message_received", requestId: SESSION_ID },
      })
    ).toBeNull();
  });
});

describe(handleTrackingWake, () => {
  it("restores collection, takes a fix and uploads for the phone's own session", async () => {
    const handler = deps();

    await expect(handleTrackingWake(wake, handler)).resolves.toBe("handled");
    expect(handler.recover).toHaveBeenCalledOnce();
    expect(handler.captureFix).toHaveBeenCalledOnce();
    expect(handler.sync).toHaveBeenCalledOnce();
  });

  it.each([
    [
      "another session",
      {
        collectorSession: () => ({
          id: OTHER_SESSION_ID,
          accountId: "driver-1",
        }),
      },
    ],
    ["no session on this phone", { collectorSession: () => null }],
    ["a signed-out phone", { currentAccountId: () => null }],
    ["another account's session", { currentAccountId: () => "driver-2" }],
  ])("does nothing for %s", async (_case, overrides) => {
    const handler = deps(overrides);

    await expect(handleTrackingWake(wake, handler)).resolves.toBe("ignored");
    expect(handler.recover).not.toHaveBeenCalled();
    expect(handler.captureFix).not.toHaveBeenCalled();
  });
});
