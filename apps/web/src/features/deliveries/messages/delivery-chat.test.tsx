import {
  BrokerMessages,
  DeliveryActivity,
  Deliveries,
} from "@roadvant/api-client";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createActivityFixture } from "../shared/testing/activity-fixture";
import { createDeliveryFixture } from "../shared/testing/delivery-fixture";
import { renderDeliveryRoute } from "../shared/testing/render-delivery-route";
import type { DeliveryMessage, DeliveryMessagesPage } from "./messages.types";

function sdkResult<T>(data: T) {
  return {
    data,
    request: new Request("http://localhost"),
    response: new Response(),
  };
}

const driverMessage: DeliveryMessage = {
  id: "message-1",
  body: "At the gate, need the PO number",
  senderRole: "driver",
  sender: { id: "driver-1", name: "Lucas Morgan" },
  sentByMe: false,
  createdAt: "2026-11-12T14:28:00.000Z",
};

function threadPage(
  overrides: Partial<DeliveryMessagesPage> = {}
): DeliveryMessagesPage {
  return {
    data: [driverMessage],
    nextCursor: null,
    canSend: true,
    seenMessageId: null,
    context: {
      loadNumber: "LOAD-1",
      organizationName: "Cedar Ridge",
      driverName: "Lucas Morgan",
    },
    ...overrides,
  };
}

async function openMessages() {
  await userEvent.click(
    await screen.findByRole("link", { name: /Message driver/u })
  );

  return screen.findByRole("list", { name: "Messages" });
}

describe("delivery chat", () => {
  beforeEach(() => {
    vi.spyOn(Deliveries, "get").mockResolvedValue(
      sdkResult({ ...createDeliveryFixture(), status: "active" as const })
    );

    vi.spyOn(DeliveryActivity, "listActivity").mockResolvedValue(
      sdkResult(createActivityFixture())
    );

    vi.spyOn(BrokerMessages, "unread").mockResolvedValue(
      sdkResult({ data: [{ deliveryId: "delivery-1", unreadCount: 1 }] })
    );

    vi.spyOn(BrokerMessages, "markRead").mockResolvedValue(sdkResult(null));
    vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  });

  afterEach(() => vi.restoreAllMocks());

  it("marks the driver's message read and sends the broker's trimmed reply", async () => {
    vi.spyOn(BrokerMessages, "list").mockResolvedValue(sdkResult(threadPage()));

    const send = vi.spyOn(BrokerMessages, "send").mockResolvedValue(
      sdkResult({
        ...driverMessage,
        id: "message-2",
        body: "PO is 448120",
        senderRole: "broker",
        sentByMe: true,
      })
    );

    await renderDeliveryRoute();

    await expect(
      screen.findByRole("link", { name: "Message driver, 1 unread" })
    ).resolves.toBeInTheDocument();

    const messages = await openMessages();

    expect(within(messages).getByText(driverMessage.body)).toBeInTheDocument();

    expect(BrokerMessages.markRead).toHaveBeenCalledWith(
      expect.objectContaining({ body: { messageId: "message-1" } })
    );

    const composer = screen.getByRole("textbox", { name: "Message" });

    expect(composer).toHaveAttribute("placeholder", "Message Lucas");
    await userEvent.type(composer, "  PO is 448120  {Enter}");

    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({
        path: { deliveryId: "delivery-1" },
        body: { body: "PO is 448120" },
      })
    );
  });

  it("keeps a closed delivery's history readable without a composer", async () => {
    vi.spyOn(BrokerMessages, "list").mockResolvedValue(
      sdkResult(threadPage({ canSend: false }))
    );

    await renderDeliveryRoute();
    const messages = await openMessages();

    expect(within(messages).getByText(driverMessage.body)).toBeInTheDocument();

    expect(screen.getByText("Closed load · read-only")).toBeInTheDocument();

    expect(
      screen.queryByRole("textbox", { name: "Message" })
    ).not.toBeInTheDocument();
  });

  it("keeps a failed send in the thread and retries the same text", async () => {
    const reply: DeliveryMessage = {
      ...driverMessage,
      id: "message-2",
      body: "PO is 448120",
      senderRole: "broker",
      sentByMe: true,
      sender: { id: "broker-1", name: "Dana Broker" },
    };

    const list = vi
      .spyOn(BrokerMessages, "list")
      .mockResolvedValue(sdkResult(threadPage()));

    const send = vi
      .spyOn(BrokerMessages, "send")
      .mockRejectedValueOnce(new Error("Network error"))
      .mockImplementationOnce(() => {
        // From now on the server's thread holds the reply too.
        list.mockResolvedValue(
          sdkResult(threadPage({ data: [reply, driverMessage] }))
        );

        return Promise.resolve(sdkResult(reply));
      });

    await renderDeliveryRoute();
    const messages = await openMessages();

    await userEvent.type(
      screen.getByRole("textbox", { name: "Message" }),
      "PO is 448120{Enter}"
    );

    await userEvent.click(
      await within(messages).findByRole("button", {
        name: "Not sent · Tap to retry",
      })
    );

    expect(send).toHaveBeenCalledTimes(2);

    expect(send).toHaveBeenLastCalledWith(
      expect.objectContaining({ body: { body: "PO is 448120" } })
    );

    await waitFor(() =>
      expect(
        within(messages).queryByRole("button", {
          name: "Not sent · Tap to retry",
        })
      ).not.toBeInTheDocument()
    );

    expect(within(messages).getAllByText("PO is 448120")).toHaveLength(1);
  });

  it("opens the chat from a link that asks for it", async () => {
    vi.spyOn(BrokerMessages, "list").mockResolvedValue(sdkResult(threadPage()));

    const { router } = await renderDeliveryRoute({
      initialEntry: "/deliveries/delivery-1?chat=true",
    });

    const messages = await screen.findByRole("list", { name: "Messages" });

    await expect(
      within(messages).findByText(driverMessage.body)
    ).resolves.toBeInTheDocument();

    await userEvent.keyboard("{Escape}");

    await waitFor(() =>
      expect(router.state.location.search).not.toHaveProperty("chat")
    );
  });
});
