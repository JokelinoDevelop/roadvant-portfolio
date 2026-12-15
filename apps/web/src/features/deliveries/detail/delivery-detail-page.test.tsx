import {
  ApiError,
  CustomerContacts,
  CustomerNotices,
  Customers,
  Deliveries,
  DeliveryActivity,
} from "@roadvant/api-client";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";

import { createActivityFixture } from "../shared/testing/activity-fixture";
import { createDeliveryFixture } from "../shared/testing/delivery-fixture";
import { renderDeliveryRoute } from "../shared/testing/render-delivery-route";

describe("delivery detail workflow", () => {
  let detail = createDeliveryFixture();

  beforeEach(() => {
    vi.spyOn(DeliveryActivity, "listActivity").mockResolvedValue({
      data: createActivityFixture(),
      request: new Request("http://localhost"),
      response: new Response(),
    });

    detail = createDeliveryFixture();
    vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  });

  afterEach(() => vi.restoreAllMocks());

  it("shows ordered stops with separate request and email states", async () => {
    vi.spyOn(Deliveries, "get").mockResolvedValue({
      data: detail,
      request: new Request("http://localhost"),
      response: new Response(),
    });

    await renderDeliveryRoute();

    await expect(
      screen.findByRole("button", { name: "Copy load number" })
    ).resolves.toBeInTheDocument();

    expect(screen.getByText(/Invitation email · Queued/u)).toBeInTheDocument();

    expect(
      screen.getByText(/Waiting for driver@example\.com to accept/u)
    ).toBeInTheDocument();

    expect(
      within(screen.getByRole("region", { name: "Stops" }))
        .getAllByRole("listitem", { name: /^Stop \d+:/u })
        .map((item) => item.textContent)
    ).toStrictEqual([
      expect.stringContaining("Pickup"),
      expect.stringContaining("Drop off"),
    ]);
  });

  it("opens the next stop with its actions and judges the load late from its ETA", async () => {
    const stops = detail.stops.map((stop) =>
      stop.id === "stop-1"
        ? {
            ...stop,
            arrivedAt: "2026-09-24T08:00:00.000Z",
            departedAt: "2026-09-24T09:00:00.000Z",
          }
        : stop
    );

    vi.spyOn(Deliveries, "get").mockResolvedValue({
      data: {
        ...detail,
        status: "active",
        stops,
        allowedActions: ["record_stop_progress"],
        eta: {
          at: "2026-09-24T20:45:00.000Z",
          basedOnLocationAt: "2026-09-24T18:00:00.000Z",
          minutesFromWindow: 38,
        },
      },
      request: new Request("http://localhost"),
      response: new Response(),
    });

    await renderDeliveryRoute();

    await expect(
      screen.findByText(/is 38m late · new ETA/u)
    ).resolves.toBeInTheDocument();

    expect(
      screen.getByRole("button", { name: /Record arrival/u })
    ).toBeInTheDocument();

    const next = within(screen.getByRole("listitem", { name: /^Stop 2:/u }));

    expect(next.getByText("Stop 2, next stop, late")).toBeInTheDocument();
  });

  /** An active load whose drop-off runs 38 minutes past its window. */
  function lateLoad(
    overrides: Partial<ReturnType<typeof createDeliveryFixture>> = {}
  ) {
    return {
      ...detail,
      status: "active" as const,
      stops: detail.stops.map((stop) =>
        stop.id === "stop-1"
          ? {
              ...stop,
              arrivedAt: "2026-09-24T08:00:00.000Z",
              departedAt: "2026-09-24T09:00:00.000Z",
            }
          : stop
      ),
      allowedActions: ["record_stop_progress" as const],
      eta: {
        at: "2026-09-24T20:45:00.000Z",
        basedOnLocationAt: "2026-09-24T18:00:00.000Z",
        minutesFromWindow: 38,
      },
      ...overrides,
    };
  }

  it("leads with notifying the customer of a late load they have not been told about", async () => {
    vi.spyOn(Deliveries, "get").mockResolvedValue({
      data: lateLoad(),
      request: new Request("http://localhost"),
      response: new Response(),
    });

    await renderDeliveryRoute();

    await expect(
      screen.findByText(/customer not told/u)
    ).resolves.toBeVisible();

    expect(
      screen.getByRole("button", { name: "Notify customer" })
    ).toBeEnabled();
  });

  it("says when the customer was told of the delay and keeps a new notice in the menu", async () => {
    vi.spyOn(Deliveries, "get").mockResolvedValue({
      data: lateLoad({
        lastCustomerNotice: {
          etaAt: "2026-09-24T20:45:00.000Z",
          recipients: ["receiving@aurora.test"],
          sentAt: "2026-09-24T18:05:00.000Z",
          stopId: "stop-2",
        },
      }),
      request: new Request("http://localhost"),
      response: new Response(),
    });

    const user = userEvent.setup();
    await renderDeliveryRoute();

    await expect(screen.findByText(/customer told /u)).resolves.toBeVisible();

    // Told already, so recording the arrival leads instead.
    expect(
      screen.queryByRole("button", { name: "Notify customer" })
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "More load actions" }));

    await expect(
      screen.findByRole("menuitem", { name: "Notify customer of a delay" })
    ).resolves.not.toHaveAttribute("aria-disabled", "true");
  });

  it("asks when to expect the truck before notifying about a late load with no live ETA", async () => {
    vi.spyOn(Deliveries, "get").mockResolvedValue({
      data: {
        ...detail,
        status: "active",
        allowedActions: ["record_stop_progress"],
        eta: null,
        stops: detail.stops.map((stop) =>
          stop.id === "stop-1"
            ? { ...stop, appointmentEnd: "2020-01-01T10:00:00.000Z" }
            : stop
        ),
      },
      request: new Request("http://localhost"),
      response: new Response(),
    });

    vi.spyOn(Customers, "get").mockResolvedValue({
      // SAFETY: Only the field the notice form reads is populated.
      data: { email: "receiving@aurora.test" } as never,
      request: new Request("http://localhost"),
      response: new Response(),
    });

    vi.spyOn(CustomerContacts, "list").mockResolvedValue({
      data: { data: [] },
      request: new Request("http://localhost"),
      response: new Response(),
    });

    const send = vi.spyOn(CustomerNotices, "send");
    const user = userEvent.setup();
    await renderDeliveryRoute();

    await user.click(
      await screen.findByRole("button", { name: "Notify customer" })
    );

    const dialog = within(await screen.findByRole("dialog"));

    await waitFor(() =>
      expect(dialog.getByLabelText("Send to")).toHaveValue(
        "receiving@aurora.test"
      )
    );

    // No time typed: the email would have nothing to promise.
    await user.click(dialog.getByRole("button", { name: "Send notice" }));

    await expect(
      dialog.findByText("Say when you expect the truck")
    ).resolves.toBeVisible();

    expect(send).not.toHaveBeenCalled();
  });

  it.each(["completed", "cancelled"] as const)(
    "does not advertise remaining stops as upcoming on a %s delivery",
    async (status) => {
      vi.spyOn(Deliveries, "get").mockResolvedValue({
        data: { ...detail, status },
        request: new Request("http://localhost"),
        response: new Response(),
      });

      await renderDeliveryRoute();

      const route = await screen.findByRole("region", { name: "Stops" });

      expect(route).not.toHaveTextContent("next stop");
    }
  );

  it("returns to the list with the current filters", async () => {
    vi.spyOn(Deliveries, "get").mockResolvedValue({
      data: detail,
      request: new Request("http://localhost"),
      response: new Response(),
    });

    const user = userEvent.setup();
    const { router } = await renderDeliveryRoute();

    await screen.findByRole("button", { name: "Copy load number" });

    await user.click(
      within(screen.getByRole("navigation", { name: "breadcrumb" })).getByRole(
        "link",
        { name: "Dispatch board" }
      )
    );

    expect(router.state.location.pathname).toBe("/deliveries");

    expect(router.state.location.search).toMatchObject({
      page: 2,
      pageSize: 25,
      search: "LOAD",
      status: "active",
    });
  });

  it.each([
    ["an unknown id (404)", new ApiError("Not found", 404)],
    [
      "a malformed id (400)",
      new ApiError("Validation failed (uuid is expected)", 400),
    ],
  ])(
    "shows a missing-delivery state with a way back for %s",
    async (_case, error) => {
      const get = vi.spyOn(Deliveries, "get").mockRejectedValue(error);

      await renderDeliveryRoute();

      await expect(
        screen.findByRole("heading", { name: "Load not found" })
      ).resolves.toBeInTheDocument();

      expect(
        screen.getByRole("link", { name: "Back to deliveries" })
      ).toHaveAttribute("href", "/deliveries");

      // Neither the raw API message nor a retry: asking again cannot help.
      expect(screen.queryByText(error.message)).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
      expect(get).toHaveBeenCalledOnce();
    }
  );

  it("keeps the retry state for a server failure", async () => {
    vi.spyOn(Deliveries, "get").mockRejectedValue(
      new ApiError("Internal server error", 500)
    );

    await renderDeliveryRoute();

    await expect(
      screen.findByText("Couldn't load this load")
    ).resolves.toBeInTheDocument();

    expect(screen.getByRole("button", { name: "Try again" })).toBeVisible();
    expect(screen.queryByText("Load not found")).not.toBeInTheDocument();
  });

  it("retries a failed detail request", async () => {
    vi.spyOn(Deliveries, "get")
      .mockRejectedValueOnce(new Error("Network unavailable"))
      .mockResolvedValueOnce({
        data: detail,
        request: new Request("http://localhost"),
        response: new Response(),
      });

    const user = userEvent.setup();
    await renderDeliveryRoute();

    await expect(
      screen.findByText("Couldn't load this load")
    ).resolves.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Try again" }));

    await expect(
      screen.findByRole("button", { name: "Copy load number" })
    ).resolves.toBeInTheDocument();
  });
});
