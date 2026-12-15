import {
  ApiError,
  CustomerContacts,
  Customers,
  DeliveryActivity,
  Deliveries,
  TrackingLinks,
} from "@roadvant/api-client";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createActivityFixture } from "../shared/testing/activity-fixture";
import { createDeliveryFixture } from "../shared/testing/delivery-fixture";
import {
  openDeliveryAction,
  renderDeliveryRoute,
} from "../shared/testing/render-delivery-route";

const LINK_ID = "6f0c6d0a-6c1e-4a53-9f1e-0d6a2c5b7e11";

function respond<T>(data: T) {
  return {
    data,
    request: new Request("http://localhost"),
    response: new Response(),
  };
}

const LINK_URL = "https://app.example.test/t/token-value";

const activeLink = {
  id: LINK_ID,
  label: "Receiver dock",
  createdAt: "2026-11-01T10:00:00.000Z",
  lastViewedAt: null,
  viewCount: 0,
  url: LINK_URL,
};

// SAFETY: Revoking answers 204, so the SDK result has no body to type.
const noContent = respond(undefined as never);

async function openDialog(user: ReturnType<typeof userEvent.setup>) {
  await renderDeliveryRoute();

  await openDeliveryAction(user, "Share tracking");

  return screen.findByRole("dialog");
}

describe("share tracking workflow", () => {
  beforeEach(() => {
    vi.spyOn(window, "scrollTo").mockImplementation(() => {});

    vi.spyOn(Deliveries, "get").mockResolvedValue(
      respond(createDeliveryFixture())
    );

    vi.spyOn(DeliveryActivity, "listActivity").mockResolvedValue(
      respond(createActivityFixture())
    );

    vi.spyOn(Customers, "get").mockResolvedValue(
      // SAFETY: Only the fields the dialog reads are populated.
      respond({ email: "receiver@example.test" } as never)
    );

    vi.spyOn(CustomerContacts, "list").mockResolvedValue(respond({ data: [] }));

    vi.spyOn(TrackingLinks, "list").mockResolvedValue(
      respond({ data: [activeLink] })
    );
  });

  afterEach(() => vi.restoreAllMocks());

  it("shows the load's link ready to copy without making another", async () => {
    const create = vi.spyOn(TrackingLinks, "create");

    const user = userEvent.setup();
    const dialog = await openDialog(user);

    await expect(
      within(dialog).findByRole("textbox", { name: "Tracking link" })
    ).resolves.toHaveValue(LINK_URL);

    expect(create).not.toHaveBeenCalled();
  });

  it("makes the customer's link once for a load nobody follows, and none after it is turned off", async () => {
    const links: (typeof activeLink)[] = [];

    // Read on every call: the list follows what create and revoke did.
    vi.spyOn(TrackingLinks, "list").mockImplementation(() => {
      const data = [...links];

      return Promise.resolve(respond({ data }));
    });

    const create = vi.spyOn(TrackingLinks, "create").mockImplementation(() => {
      links.push(activeLink);

      return Promise.resolve(
        respond({
          emailStatus: "not_requested" as const,
          link: activeLink,
          url: LINK_URL,
        })
      );
    });

    vi.spyOn(TrackingLinks, "revoke").mockImplementation(() => {
      links.length = 0;

      return Promise.resolve(noContent);
    });

    const user = userEvent.setup();
    const dialog = await openDialog(user);

    await expect(
      within(dialog).findByRole("textbox", { name: "Tracking link" })
    ).resolves.toHaveValue(LINK_URL);

    expect(create).toHaveBeenCalledExactlyOnceWith({
      path: { deliveryId: "delivery-1" },
      body: { label: "Acme Logistics" },
      throwOnError: true,
    });

    await user.click(
      within(dialog).getByRole("button", {
        name: "Turn off the link for Receiver dock",
      })
    );

    await user.click(await screen.findByRole("button", { name: "Turn off" }));

    // With the last link off, a new one is the dispatcher's call.
    await expect(
      within(dialog).findByRole("button", { name: "New link" })
    ).resolves.toBeEnabled();

    expect(create).toHaveBeenCalledOnce();
  });

  it("emails a link of its own to the prefilled customer address", async () => {
    const create = vi
      .spyOn(TrackingLinks, "create")
      .mockResolvedValue(
        respond({ emailStatus: "sent", link: activeLink, url: LINK_URL })
      );

    const success = vi.spyOn(toast, "success");
    const user = userEvent.setup();
    const dialog = await openDialog(user);

    const email = await within(dialog).findByLabelText(/email it to someone/iu);

    await waitFor(() => expect(email).toHaveValue("receiver@example.test"));

    await user.click(within(dialog).getByRole("button", { name: "Send" }));

    await waitFor(() =>
      expect(create).toHaveBeenCalledExactlyOnceWith({
        path: { deliveryId: "delivery-1" },
        body: {
          email: "receiver@example.test",
          label: "receiver@example.test",
        },
        throwOnError: true,
      })
    );

    await waitFor(() =>
      expect(success).toHaveBeenCalledWith("Tracking link emailed.")
    );
  });

  it("reports the error when a link cannot be made", async () => {
    vi.spyOn(TrackingLinks, "list").mockResolvedValue(respond({ data: [] }));

    vi.spyOn(TrackingLinks, "create").mockRejectedValue(
      new ApiError("This delivery ended too long ago to share tracking", 409)
    );

    const error = vi.spyOn(toast, "error");
    const user = userEvent.setup();
    const dialog = await openDialog(user);

    await waitFor(() =>
      expect(error).toHaveBeenCalledWith(
        "This delivery ended too long ago to share tracking"
      )
    );

    expect(
      within(dialog).queryByRole("textbox", { name: "Tracking link" })
    ).toBeNull();
  });

  it("turns off the chosen link and refreshes the list", async () => {
    const revoke = vi
      .spyOn(TrackingLinks, "revoke")
      .mockResolvedValue(noContent);

    const user = userEvent.setup();
    const dialog = await openDialog(user);

    await user.click(
      await within(dialog).findByRole("button", {
        name: "Turn off the link for Receiver dock",
      })
    );

    await user.click(await screen.findByRole("button", { name: "Turn off" }));

    await waitFor(() =>
      expect(revoke).toHaveBeenCalledExactlyOnceWith({
        path: { deliveryId: "delivery-1", linkId: LINK_ID },
        throwOnError: true,
      })
    );

    await waitFor(() => expect(TrackingLinks.list).toHaveBeenCalledTimes(2));
  });
});
