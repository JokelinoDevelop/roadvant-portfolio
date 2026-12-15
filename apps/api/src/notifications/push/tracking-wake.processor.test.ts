import type { Job } from "bullmq";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mock } from "vitest-mock-extended";

import type { DriverPushTokensService } from "@/driver/push/driver-push-tokens.service";
import type { IEnv } from "@/env";

import { ExpoPushClient } from "./expo-push.client";
import { TrackingWakeProcessor } from "./tracking-wake.processor";
import { TRACKING_WAKE_JOB } from "./tracking-wake.queue";

vi.mock(import("@/env"), async () => {
  const { mock: mockEnv } = await import("vitest-mock-extended");

  return { env: mockEnv<IEnv>({ EXPO_ACCESS_TOKEN: undefined }) };
});

const SESSION_ID = "00000000-0000-4000-8000-000000000001";
const DRIVER_ID = "00000000-0000-4000-8000-000000000002";
const TOKEN_ID = "00000000-0000-4000-8000-000000000003";
const OTHER_TOKEN_ID = "00000000-0000-4000-8000-000000000004";

function wakeJob() {
  return mock<Job<unknown>>({
    name: TRACKING_WAKE_JOB,
    data: { sessionId: SESSION_ID, driverId: DRIVER_ID },
  });
}

describe(TrackingWakeProcessor, () => {
  let tokens: ReturnType<typeof mock<DriverPushTokensService>>;
  let fetchMock: ReturnType<typeof vi.fn<typeof fetch>>;
  let processor: TrackingWakeProcessor;

  beforeEach(() => {
    tokens = mock<DriverPushTokensService>();
    fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchMock);
    processor = new TrackingWakeProcessor(tokens, new ExpoPushClient());

    tokens.tokensFor.mockResolvedValue([
      { id: TOKEN_ID, token: "ExponentPushToken[phone]" },
      { id: OTHER_TOKEN_ID, token: "ExponentPushToken[old-phone]" },
    ]);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("sends a silent, data-only wake and forgets uninstalled phones", async () => {
    fetchMock.mockResolvedValue(
      Response.json({
        data: [
          { status: "ok", id: "ticket-1" },
          {
            status: "error",
            message: "not registered",
            details: { error: "DeviceNotRegistered" },
          },
        ],
      })
    );

    await processor.process(wakeJob());

    const init = fetchMock.mock.calls[0]?.[1];
    const sent: unknown = JSON.parse(String(init?.body));

    expect(sent).toStrictEqual(
      ["ExponentPushToken[phone]", "ExponentPushToken[old-phone]"].map(
        (to) => ({
          to,
          data: { kind: "tracking_wake", sessionId: SESSION_ID },
          _contentAvailable: true,
          priority: "high",
        })
      )
    );

    expect(tokens.removeUnregistered).toHaveBeenCalledWith([OTHER_TOKEN_ID]);
  });

  it("sends nothing to a driver without a registered phone", async () => {
    tokens.tokensFor.mockResolvedValue([]);

    await processor.process(wakeJob());

    expect(fetchMock).not.toHaveBeenCalled();
  });
});
