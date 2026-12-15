import type { Job } from "bullmq";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mock } from "vitest-mock-extended";

import type { DriverPushTokensService } from "@/driver/push/driver-push-tokens.service";
import type { IEnv } from "@/env";

import { ExpoPushClient } from "./expo-push.client";
import { PushRejectedError } from "./push.exceptions";
import { PushProcessor } from "./push.processor";
import { PUSH_RECEIPTS_JOB, PUSH_SEND_JOB } from "./push.queue";
import type { PushQueue } from "./push.queue";
import { PushReconciler } from "./push.reconciler";
import type { PushRepository } from "./push.repository";

vi.mock(import("@/env"), async () => {
  const { mock: mockEnv } = await import("vitest-mock-extended");

  return { env: mockEnv<IEnv>({ EXPO_ACCESS_TOKEN: undefined }) };
});

type FetchMock = ReturnType<typeof vi.fn<typeof fetch>>;

type ExpoTicket = {
  status: string;
  id?: string;
  message?: string;
  details?: { error: string };
};

/** Expo's push API answers 200 with `{ data }`: tickets, or receipts by id. */
function expoResponse(data: ExpoTicket[] | Record<string, ExpoTicket>) {
  return Response.json({ data });
}

/** Expo's error envelope with a non-200 status. */
function expoError(status: number, message: string) {
  return Response.json(
    { errors: [{ code: "INTERNAL_SERVER_ERROR", message }] },
    { status }
  );
}

/** The JSON body of the `index`-th request the SDK sent to Expo. */
function sentBody(fetchMock: FetchMock, index = 0) {
  const init = fetchMock.mock.calls[index]?.[1];

  return JSON.parse(String(init?.body));
}

const PUSH_ID = "00000000-0000-4000-8000-000000000001";
const TOKEN_ID = "00000000-0000-4000-8000-000000000002";
const OTHER_TOKEN_ID = "00000000-0000-4000-8000-000000000003";
const REQUEST_ID = "00000000-0000-4000-8000-000000000004";

function sendJob(attemptsMade = 0) {
  return mock<Job<unknown>>({
    name: PUSH_SEND_JOB,
    data: { pushId: PUSH_ID },
    attemptsMade,
    opts: { attempts: 3 },
  });
}

describe(PushProcessor, () => {
  let pushes: ReturnType<typeof mock<PushRepository>>;
  let queue: ReturnType<typeof mock<PushQueue>>;
  let tokens: ReturnType<typeof mock<DriverPushTokensService>>;
  let fetchMock: FetchMock;
  let processor: PushProcessor;

  beforeEach(() => {
    pushes = mock<PushRepository>();
    queue = mock<PushQueue>();
    tokens = mock<DriverPushTokensService>();
    fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchMock);

    processor = new PushProcessor(
      pushes,
      queue,
      tokens,
      new ExpoPushClient(),
      mock<PushReconciler>()
    );

    pushes.findForSending.mockResolvedValue({
      status: "pending",
      notificationId: "notification-1",
      recipientUserId: "driver-1",
      kind: "driver_request_received",
      payload: { loadNumber: "L-100", requestId: REQUEST_ID },
    });

    tokens.tokensFor.mockResolvedValue([
      { id: TOKEN_ID, token: "ExponentPushToken[phone]" },
    ]);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("sends a lock-screen-safe message and schedules the receipt check", async () => {
    fetchMock.mockResolvedValue(
      expoResponse([{ status: "ok", id: "ticket-1" }])
    );

    await processor.process(sendJob());

    expect(fetchMock).toHaveBeenCalledWith(
      "https://exp.host/--/api/v2/push/send",
      expect.objectContaining({ method: "post" })
    );

    expect(sentBody(fetchMock)).toStrictEqual([
      expect.objectContaining({
        to: "ExponentPushToken[phone]",
        title: "New load request",
        body: "Load L-100",
        data: { kind: "driver_request_received", requestId: REQUEST_ID },
      }),
    ]);

    expect(pushes.finish).toHaveBeenCalledWith(
      PUSH_ID,
      "sent",
      expect.any(Date)
    );

    expect(queue.enqueueReceiptCheck).toHaveBeenCalledWith(PUSH_ID, [
      { ticketId: "ticket-1", pushTokenId: TOKEN_ID },
    ]);
  });

  it("skips a driver with no registered phone", async () => {
    tokens.tokensFor.mockResolvedValue([]);

    await processor.process(sendJob());

    expect(fetchMock).not.toHaveBeenCalled();

    expect(pushes.finish).toHaveBeenCalledWith(
      PUSH_ID,
      "skipped",
      expect.any(Date)
    );
  });

  it("forgets an unregistered token and still sends to the driver's other phone", async () => {
    tokens.tokensFor.mockResolvedValue([
      { id: TOKEN_ID, token: "ExponentPushToken[old]" },
      { id: OTHER_TOKEN_ID, token: "ExponentPushToken[new]" },
    ]);

    fetchMock.mockResolvedValue(
      expoResponse([
        {
          status: "error",
          message: "gone",
          details: { error: "DeviceNotRegistered" },
        },
        { status: "ok", id: "ticket-2" },
      ])
    );

    await processor.process(sendJob());

    expect(tokens.removeUnregistered).toHaveBeenCalledWith([TOKEN_ID]);

    expect(pushes.finish).toHaveBeenCalledWith(
      PUSH_ID,
      "sent",
      expect.any(Date)
    );
  });

  it("keeps the push pending and rethrows when the push service fails before the last attempt", async () => {
    fetchMock.mockResolvedValue(expoError(500, "down"));

    await expect(processor.process(sendJob(0))).rejects.toThrow("down");

    expect(pushes.recordRetry).toHaveBeenCalledWith(PUSH_ID, expect.any(Date));
    expect(pushes.finish).not.toHaveBeenCalled();
  });

  it("records the push failed once Expo keeps refusing on the last attempt", async () => {
    fetchMock.mockResolvedValue(
      expoResponse([
        {
          status: "error",
          message: "slow down",
          details: { error: "MessageRateExceeded" },
        },
      ])
    );

    await expect(processor.process(sendJob(2))).rejects.toBeInstanceOf(
      PushRejectedError
    );

    expect(pushes.finish).toHaveBeenCalledWith(
      PUSH_ID,
      "failed",
      expect.any(Date)
    );
  });

  it("counts a failure outside the push service, so the push ends as failed", async () => {
    tokens.tokensFor.mockRejectedValue(new Error("connection reset"));

    await expect(processor.process(sendJob(2))).rejects.toThrow(
      "connection reset"
    );

    expect(pushes.finish).toHaveBeenCalledWith(
      PUSH_ID,
      "failed",
      expect.any(Date)
    );
  });

  it("does nothing for a push that is no longer pending", async () => {
    pushes.findForSending.mockResolvedValue({
      status: "sent",
      notificationId: "notification-1",
      recipientUserId: "driver-1",
      kind: "driver_request_received",
      payload: { loadNumber: "L-100", requestId: REQUEST_ID },
    });

    await processor.process(sendJob());

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("forgets tokens whose receipts say the app was uninstalled", async () => {
    fetchMock.mockResolvedValue(
      expoResponse({
        "ticket-1": {
          status: "error",
          message: "gone",
          details: { error: "DeviceNotRegistered" },
        },
        "ticket-2": { status: "ok" },
      })
    );

    await processor.process(
      mock<Job<unknown>>({
        name: PUSH_RECEIPTS_JOB,
        data: {
          tickets: [
            { ticketId: "ticket-1", pushTokenId: TOKEN_ID },
            { ticketId: "ticket-2", pushTokenId: OTHER_TOKEN_ID },
          ],
        },
      })
    );

    expect(sentBody(fetchMock)).toStrictEqual({
      ids: ["ticket-1", "ticket-2"],
    });

    expect(tokens.removeUnregistered).toHaveBeenCalledWith([TOKEN_ID]);
  });
});
