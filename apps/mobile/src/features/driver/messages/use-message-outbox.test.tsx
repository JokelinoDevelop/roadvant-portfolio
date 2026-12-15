import { DriverMessages } from "@roadvant/api-client";
import { QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import type { PropsWithChildren } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createQueryClient } from "@/lib/tanstack-query/query-client";

import { useMessageOutbox } from "./use-message-outbox";

vi.mock(import("expo-crypto"), () => ({
  randomUUID: () => crypto.randomUUID(),
}));

const reply = {
  id: "message-2",
  body: "Running 20 minutes late",
  senderRole: "driver" as const,
  sender: { id: "driver-1", name: "Daniel Carter" },
  sentByMe: true,
  createdAt: "2026-11-12T14:30:00.000Z",
};

function sdkResult<T>(data: T) {
  return {
    data,
    request: new Request("http://localhost"),
    response: new Response(),
  };
}

function renderOutbox() {
  const queryClient = createQueryClient();

  return renderHook(() => useMessageOutbox("driver-1", "request-1"), {
    wrapper: ({ children }: PropsWithChildren) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    ),
  });
}

describe("message outbox", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("keeps a failed send as not sent and retries the same text and key", async () => {
    const send = vi
      .spyOn(DriverMessages, "send")
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce(sdkResult(reply));

    const { result } = renderOutbox();

    act(() => result.current.send("Running 20 minutes late"));

    await waitFor(() =>
      expect(result.current.messages).toMatchObject([
        { body: "Running 20 minutes late", status: "failed" },
      ])
    );

    const [failed] = result.current.messages;

    if (!failed) {
      throw new Error("The failed message left the outbox");
    }

    act(() => result.current.retry(failed));

    await waitFor(() => expect(result.current.messages).toStrictEqual([]));

    expect(send).toHaveBeenCalledTimes(2);

    const [firstAttempt, retryAttempt] = send.mock.calls.map(
      ([options]) => options
    );

    // The server replays the first attempt if it was recorded after all.
    expect(retryAttempt?.headers).toStrictEqual(firstAttempt?.headers);

    expect(retryAttempt).toMatchObject({
      path: { requestId: "request-1" },
      body: { body: "Running 20 minutes late" },
      headers: { "Idempotency-Key": expect.any(String) },
    });
  });
});
