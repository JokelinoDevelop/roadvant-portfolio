import { DeliveryActivity, Deliveries } from "@roadvant/api-client";
import type { DeliveryListResponseDtoOutput } from "@roadvant/api-client";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { deliveriesKeys } from "../deliveries.queries";
import { deliveryListSearchSchema } from "../shared/delivery-list-search";
import { createActivityFixture } from "../shared/testing/activity-fixture";
import { renderDeliveryRoute } from "../shared/testing/render-delivery-route";

const delivery = {
  allowedActions: [],
  attentionReasons: [],
  attentionSnoozedUntil: null,
  finalStop: null,
  customer: {
    id: "11111111-1111-4111-8111-111111111111",
    name: "Acme Logistics",

    archivedAt: null,
  },
  carrier: null,
  rosterDriver: null,
  rateCents: null,
  carrierRateCents: null,
  driverPayCents: null,
  marginCents: null,
  truckNumber: null,
  trailerNumber: null,
  currentRequest: null,
  destination: null,
  id: "delivery-1",
  loadNumber: "LOAD-1",
  nextStop: null,
  origin: null,
  status: "active" as const,
  stopProgress: { completed: 0, total: 0 },
  tracking: null,
  latestCheckIn: null,
  updatedAt: "2026-09-23T10:00:00.000Z",
};

describe("deliveries table", () => {
  beforeEach(() => {
    vi.spyOn(DeliveryActivity, "listActivity").mockResolvedValue({
      data: createActivityFixture(),
      request: new Request("http://localhost"),
      response: new Response(),
    });

    vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("asks the map board for the same deliveries as the list's view", async () => {
    vi.spyOn(Deliveries, "list").mockResolvedValue({
      data: response([delivery], 1),
      request: new Request("http://localhost"),
      response: new Response(),
    });

    const livePositions = vi
      .spyOn(Deliveries, "livePositions")
      .mockResolvedValue({
        data: { data: [], plannedStops: [] },
        request: new Request("http://localhost"),
        response: new Response(),
      });

    await renderDeliveryRoute({
      initialEntry: "/deliveries?status=today_pickups&search=LOAD&layout=map",
    });

    // Paging and sorting belong to the list; the board takes every match.
    await waitFor(() =>
      expect(livePositions).toHaveBeenCalledWith({
        query: { nextStopType: "pickup", search: "LOAD", view: "today" },
        throwOnError: true,
      })
    );
  });

  it("opens Today from its tab with the matching API filters", async () => {
    vi.spyOn(Deliveries, "list").mockResolvedValue({
      data: response([delivery], 1),
      request: new Request("http://localhost"),
      response: new Response(),
    });

    const user = userEvent.setup();

    const { router } = await renderDeliveryRoute({
      initialEntry: "/deliveries",
    });

    await user.click(await screen.findByRole("tab", { name: /^Today/u }));

    await waitFor(() => {
      expect(router.state.location.search).toMatchObject({ status: "today" });
    });

    await waitFor(() => {
      expect(Deliveries.list).toHaveBeenLastCalledWith({
        query: expect.objectContaining({
          sortBy: "nextAppointment",
          view: "today",
        }),
        throwOnError: true,
      });
    });
  });

  it("narrows Today to pickups from the Filter menu, and its chip returns to Today", async () => {
    vi.spyOn(Deliveries, "list").mockResolvedValue({
      data: response([delivery], 1),
      request: new Request("http://localhost"),
      response: new Response(),
    });

    const user = userEvent.setup();

    const { router } = await renderDeliveryRoute({
      initialEntry: "/deliveries?status=today&search=LOAD",
    });

    await screen.findByText("LOAD-1");
    await user.click(screen.getByRole("button", { name: "Filter" }));
    await user.click(await screen.findByRole("option", { name: "Next stop" }));

    await user.click(
      await screen.findByRole("option", { name: /Pickup today/u })
    );

    await waitFor(() =>
      expect(Deliveries.list).toHaveBeenLastCalledWith({
        query: expect.objectContaining({
          nextStopType: "pickup",
          search: "LOAD",
          view: "today",
        }),
        throwOnError: true,
      })
    );

    // The filter narrows the tab it was chosen in; the tab stays open.
    expect(screen.getByRole("tab", { name: /^Today/u })).toHaveAttribute(
      "aria-selected",
      "true"
    );

    await user.click(
      screen.getByRole("button", { name: "Remove next stop filter" })
    );

    await waitFor(() =>
      expect(router.state.location.search).toMatchObject({
        search: "LOAD",
        status: "today",
      })
    );
  });

  it("opens Needs attention from its tab, not as a filter", async () => {
    vi.spyOn(Deliveries, "list").mockResolvedValue({
      data: response([delivery], 1),
      request: new Request("http://localhost"),
      response: new Response(),
    });

    const user = userEvent.setup();

    await renderDeliveryRoute({ initialEntry: "/deliveries?search=LOAD" });

    await screen.findByText("LOAD-1");
    await user.click(screen.getByRole("tab", { name: /^Needs attention/u }));

    await waitFor(() =>
      expect(Deliveries.list).toHaveBeenLastCalledWith({
        query: expect.objectContaining({ search: "LOAD", view: "attention" }),
        throwOnError: true,
      })
    );

    expect(
      screen.getByRole("tab", { name: /^Needs attention/u })
    ).toHaveAttribute("aria-selected", "true");

    // A tab is not also listed as an applied filter.
    expect(
      screen.queryByRole("group", { name: "Applied filters" })
    ).not.toBeInTheDocument();
  });

  it("narrows to tomorrow's stops from the Filter menu, soonest first, and drops the day on a tab without stops", async () => {
    vi.spyOn(Deliveries, "list").mockResolvedValue({
      data: response([delivery], 1),
      request: new Request("http://localhost"),
      response: new Response(),
    });

    const user = userEvent.setup();

    const { router } = await renderDeliveryRoute({
      initialEntry: "/deliveries?status=today&search=LOAD",
    });

    await screen.findByText("LOAD-1");
    await user.click(screen.getByRole("button", { name: "Filter" }));
    await user.click(await screen.findByRole("option", { name: "Next stop" }));
    await user.click(await screen.findByRole("option", { name: "Tomorrow" }));

    // Tomorrow is not today: the day narrows Active instead of the Today tab.
    await waitFor(() =>
      expect(router.state.location.search).toMatchObject({
        day: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/u),
        search: "LOAD",
        status: "ongoing",
      })
    );

    await waitFor(() =>
      expect(Deliveries.list).toHaveBeenLastCalledWith({
        query: expect.objectContaining({
          nextStopDay: router.state.location.search.day,
          sort: "asc",
          sortBy: "nextAppointment",
          view: "ongoing",
        }),
        throwOnError: true,
      })
    );

    await user.click(screen.getByRole("tab", { name: /^History/u }));

    await waitFor(() =>
      expect(router.state.location.search).toMatchObject({ status: "history" })
    );

    expect(router.state.location.search.day).toBeUndefined();
  });

  it("lists one driver's loads from the URL, and its chip drops the filter", async () => {
    vi.spyOn(Deliveries, "list").mockResolvedValue({
      data: response([delivery], 1),
      request: new Request("http://localhost"),
      response: new Response(),
    });

    const user = userEvent.setup();
    const rosterDriverId = "44444444-4444-4444-8444-444444444444";

    const { router } = await renderDeliveryRoute({
      initialEntry: `/deliveries?rosterDriverId=${rosterDriverId}`,
    });

    await screen.findByText("LOAD-1");

    expect(Deliveries.list).toHaveBeenLastCalledWith({
      query: expect.objectContaining({ rosterDriverId, view: "ongoing" }),
      throwOnError: true,
    });

    await user.click(
      screen.getByRole("button", { name: "Remove driver filter" })
    );

    await waitFor(() =>
      expect(router.state.location.search.rosterDriverId).toBeUndefined()
    );

    await waitFor(() =>
      expect(Deliveries.list).toHaveBeenLastCalledWith({
        query: expect.not.objectContaining({ rosterDriverId }),
        throwOnError: true,
      })
    );
  });

  it("clears a next-stop filter back to its tab", async () => {
    vi.spyOn(Deliveries, "list").mockResolvedValue({
      data: response([delivery], 1),
      request: new Request("http://localhost"),
      response: new Response(),
    });

    const user = userEvent.setup();

    const { router } = await renderDeliveryRoute({
      initialEntry: "/deliveries?status=today_pickups&search=LOAD",
    });

    await screen.findByText("LOAD-1");
    await user.click(screen.getByRole("button", { name: "Clear" }));

    await waitFor(() =>
      expect(router.state.location.search).toMatchObject({
        search: "LOAD",
        status: "today",
      })
    );
  });

  it("keeps status quick views in URL history and SDK requests", async () => {
    vi.spyOn(Deliveries, "list").mockResolvedValue({
      data: response([delivery], 25, 2, 25),
      request: new Request("http://localhost"),
      response: new Response(),
    });

    const user = userEvent.setup();

    const { router } = await renderDeliveryRoute({
      initialEntry: "/deliveries?search=LOAD&page=2&pageSize=25&status=active",
    });

    await expect(screen.findByText("LOAD-1")).resolves.toBeInTheDocument();
    expect(screen.getByText("No driver yet")).toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: /^History/u }));

    await waitFor(() => {
      expect(router.state.location.search).toMatchObject({
        page: 1,
        pageSize: 25,
        search: "LOAD",
        status: "history",
      });
    });

    await waitFor(() => {
      expect(Deliveries.list).toHaveBeenLastCalledWith({
        query: {
          page: 1,
          pageSize: 25,
          search: "LOAD",
          sort: "desc",
          sortBy: "updatedAt",
          view: "history",
        },
        throwOnError: true,
      });
    });

    router.history.back();

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/deliveries");

      expect(router.state.location.search).toMatchObject({
        page: 2,
        pageSize: 25,
        search: "LOAD",
        status: "active",
      });
    });

    expect(Deliveries.list).toHaveBeenCalledWith({
      query: {
        page: 1,
        pageSize: 25,
        search: "LOAD",
        sort: "desc",
        sortBy: "updatedAt",
        view: "history",
      },
      throwOnError: true,
    });
  });

  it("broadens a legacy single-status filter when its grouped view is clicked", async () => {
    vi.spyOn(Deliveries, "list").mockResolvedValue({
      data: response([delivery], 1),
      request: new Request("http://localhost"),
      response: new Response(),
    });

    const { router } = await renderDeliveryRoute({
      initialEntry: "/deliveries?status=active&page=2&search=LOAD",
    });

    await screen.findByText("LOAD-1");

    await userEvent
      .setup()
      .click(screen.getByRole("tab", { name: /^Active/u }));

    await waitFor(() =>
      expect(router.state.location.search).toMatchObject({
        status: "ongoing",
        page: 1,
        search: "LOAD",
      })
    );

    expect(Deliveries.list).toHaveBeenLastCalledWith({
      query: {
        page: 1,
        pageSize: 50,
        search: "LOAD",
        sortBy: "urgency",
        view: "ongoing",
      },
      throwOnError: true,
    });
  });

  it("uses URL filters and pagination in the SDK request, resetting page when status changes", async () => {
    vi.spyOn(Deliveries, "list").mockResolvedValue({
      data: response([delivery], 25, 2, 10),
      request: new Request("http://localhost"),
      response: new Response(),
    });

    const user = userEvent.setup();

    const { router } = await renderDeliveryRoute({
      initialEntry: "/deliveries?search=LOAD&page=2&pageSize=10&status=active",
    });

    await expect(screen.findByText("LOAD-1")).resolves.toBeInTheDocument();

    expect(
      screen.getByRole("searchbox", { name: /Filter loads/u })
    ).toHaveValue("LOAD");

    expect(screen.getByText("Page 2 of 3")).toBeInTheDocument();

    await waitFor(() => {
      expect(Deliveries.list).toHaveBeenCalledWith({
        query: {
          page: 2,
          pageSize: 10,
          search: "LOAD",
          sort: "desc",
          sortBy: "updatedAt",
          status: "active",
        },
        throwOnError: true,
      });
    });

    await user.click(screen.getByRole("tab", { name: /^History/u }));

    await waitFor(() => {
      expect(router.state.location.search).toMatchObject({
        page: 1,
        status: "history",
      });
    });

    await waitFor(() => {
      expect(Deliveries.list).toHaveBeenLastCalledWith({
        query: {
          page: 1,
          pageSize: 10,
          search: "LOAD",
          sort: "desc",
          sortBy: "updatedAt",
          view: "history",
        },
        throwOnError: true,
      });
    });
  });

  it("narrows History to one outcome and clears back to History", async () => {
    vi.spyOn(Deliveries, "list").mockResolvedValue({
      data: response([delivery], 1),
      request: new Request("http://localhost"),
      response: new Response(),
    });

    const user = userEvent.setup();

    const { router } = await renderDeliveryRoute({
      initialEntry: "/deliveries?status=history&search=LOAD&page=2",
    });

    await screen.findByText("LOAD-1");

    await user.click(screen.getByRole("button", { name: "Filter" }));
    await user.click(await screen.findByRole("option", { name: "Status" }));

    // Drafts, active loads and loads awaiting a driver have tabs of their own.
    for (const name of ["Draft", "Active", "Awaiting driver"]) {
      expect(screen.queryByRole("option", { name })).not.toBeInTheDocument();
    }

    await user.click(await screen.findByRole("option", { name: "Completed" }));

    await waitFor(() =>
      expect(router.state.location.search).toMatchObject({
        status: "completed",
        page: 1,
        search: "LOAD",
      })
    );

    expect(Deliveries.list).toHaveBeenLastCalledWith({
      query: {
        page: 1,
        pageSize: 50,
        search: "LOAD",
        sort: "desc",
        sortBy: "updatedAt",
        status: "completed",
      },
      throwOnError: true,
    });

    await user.click(
      screen.getByRole("button", { name: "Remove status filter" })
    );

    await waitFor(() =>
      expect(Deliveries.list).toHaveBeenLastCalledWith({
        query: {
          page: 1,
          pageSize: 50,
          search: "LOAD",
          sort: "desc",
          sortBy: "updatedAt",
          view: "history",
        },
        throwOnError: true,
      })
    );
  });

  it("orders the list from the display menu and resets to the view's default", async () => {
    vi.spyOn(Deliveries, "list").mockResolvedValue({
      data: response([delivery], 1),
      request: new Request("http://localhost"),
      response: new Response(),
    });

    const user = userEvent.setup();

    const { router } = await renderDeliveryRoute({
      initialEntry: "/deliveries?status=all",
    });

    await screen.findByText("LOAD-1");

    await user.click(screen.getByRole("button", { name: /^Display options/u }));

    await user.click(
      screen.getByRole("button", { name: /^Ordering direction: Newest first/u })
    );

    await waitFor(() =>
      expect(router.state.location.search).toMatchObject({
        sort: "updated_asc",
      })
    );

    expect(Deliveries.list).toHaveBeenLastCalledWith({
      query: { page: 1, pageSize: 50, sort: "asc", sortBy: "updatedAt" },
      throwOnError: true,
    });

    await user.click(screen.getByRole("button", { name: "Reset to default" }));

    await waitFor(() =>
      expect(router.state.location.search.sort).toBeUndefined()
    );
  });

  it("clears the filter chips without leaving the view or dropping the search", async () => {
    vi.spyOn(Deliveries, "list").mockResolvedValue({
      data: response([delivery], 1),
      request: new Request("http://localhost"),
      response: new Response(),
    });

    const user = userEvent.setup();
    const carrierId = "33333333-3333-4333-8333-333333333333";

    const { router } = await renderDeliveryRoute({
      initialEntry: `/deliveries?status=active&search=LOAD&carrierId=${carrierId}`,
    });

    await screen.findByText("LOAD-1");
    await user.click(screen.getByRole("button", { name: "Clear" }));

    await waitFor(() => {
      expect(router.state.location.search).toMatchObject({
        search: "LOAD",
        status: "ongoing",
      });
    });

    expect(router.state.location.search.carrierId).toBeUndefined();
  });

  it("drops a chosen ordering when the view changes", async () => {
    vi.spyOn(Deliveries, "list").mockResolvedValue({
      data: response([delivery], 1),
      request: new Request("http://localhost"),
      response: new Response(),
    });

    const user = userEvent.setup();

    const { router } = await renderDeliveryRoute({
      initialEntry: "/deliveries?status=today&sort=updated_desc",
    });

    await screen.findByText("LOAD-1");
    await user.click(screen.getByRole("tab", { name: /^Needs a driver/u }));

    await waitFor(() => {
      expect(router.state.location.search).toMatchObject({
        status: "unassigned",
      });
    });

    expect(router.state.location.search.sort).toBeUndefined();
  });

  it("resets to page one when the page size changes", async () => {
    vi.spyOn(Deliveries, "list").mockResolvedValue({
      data: response([delivery], 50, 3, 10),
      request: new Request("http://localhost"),
      response: new Response(),
    });

    const user = userEvent.setup();

    const { router } = await renderDeliveryRoute({
      initialEntry: "/deliveries?page=3&pageSize=10",
    });

    await expect(screen.findByText("Page 3 of 5")).resolves.toBeInTheDocument();
    await user.click(screen.getByRole("combobox", { name: "Rows per page" }));
    await user.click(await screen.findByRole("option", { name: "25" }));

    await waitFor(() => {
      expect(router.state.location.search).toMatchObject({
        page: 1,
        pageSize: 25,
      });
    });

    await waitFor(() => {
      expect(Deliveries.list).toHaveBeenLastCalledWith({
        query: {
          page: 1,
          pageSize: 25,
          sortBy: "urgency",
          view: "ongoing",
        },
        throwOnError: true,
      });
    });
  });

  it("shows the actual delivery range for paginated results", async () => {
    const rows = Array.from({ length: 10 }, (_, index) => ({
      ...delivery,
      id: `delivery-${index}`,
      loadNumber: `LOAD-${index}`,
    }));

    vi.spyOn(Deliveries, "list").mockResolvedValue({
      data: response(rows, 25, 2, 10),
      request: new Request("http://localhost"),
      response: new Response(),
    });

    await renderDeliveryRoute({
      initialEntry: "/deliveries?page=2&pageSize=10",
    });

    await expect(
      screen.findByText("Showing 11–20 of 25 loads")
    ).resolves.toBeInTheDocument();
  });

  it("shows the loaded range on the final page", async () => {
    vi.spyOn(Deliveries, "list").mockResolvedValue({
      data: response(
        Array.from({ length: 5 }, (_, index) => ({
          ...delivery,
          id: `delivery-${index}`,
        })),
        25,
        3,
        10
      ),
      request: new Request("http://localhost"),
      response: new Response(),
    });

    await renderDeliveryRoute({
      initialEntry: "/deliveries?page=3&pageSize=10",
    });

    await expect(
      screen.findByText("Showing 21–25 of 25 loads")
    ).resolves.toBeInTheDocument();
  });

  it("counts on each tab the loads it lists", async () => {
    vi.spyOn(Deliveries, "list").mockResolvedValue({
      data: {
        ...response([delivery], 5, 1, 10, {
          active: 3,
          awaiting_driver: 2,
          cancelled: 0,
          completed: 1,
          draft: 11,
        }),
      },
      request: new Request("http://localhost"),
      response: new Response(),
    });

    await renderDeliveryRoute({ initialEntry: "/deliveries" });

    // The open tab shows its own total. Needs a driver sums the loads
    // still being planned and the ones waiting on an answer; a tab nobody
    // has rows for still reports 0 rather than vanishing.
    await expect(
      screen.findByRole("tab", { name: /^Active 5$/u })
    ).resolves.toBeInTheDocument();

    for (const name of [
      /^Needs attention 0$/u,
      /^Needs a driver 13$/u,
      /^To close out 0$/u,
      /^History 1$/u,
    ]) {
      expect(screen.getByRole("tab", { name })).toBeInTheDocument();
    }
  });

  it("says nothing matched instead of paging through an empty result", async () => {
    vi.spyOn(Deliveries, "list").mockResolvedValue({
      data: response([], 0),
      request: new Request("http://localhost"),
      response: new Response(),
    });

    await renderDeliveryRoute({ initialEntry: "/deliveries?search=NOPE" });

    await expect(
      screen.findByText("No matching loads")
    ).resolves.toBeInTheDocument();

    expect(screen.queryByText(/^Showing/u)).not.toBeInTheDocument();
    expect(screen.queryByText("Rows per page")).not.toBeInTheDocument();
  });

  it("says how to start when the organization has no loads at all", async () => {
    vi.spyOn(Deliveries, "list").mockResolvedValue({
      data: response([], 0),
      request: new Request("http://localhost"),
      response: new Response(),
    });

    await renderDeliveryRoute({ initialEntry: "/deliveries" });

    await expect(
      screen.findByText("No loads on the board yet")
    ).resolves.toBeInTheDocument();

    expect(screen.queryByText("0 loads")).not.toBeInTheDocument();
  });

  it("does not invent a loaded range for an out-of-range page", async () => {
    vi.spyOn(Deliveries, "list").mockResolvedValue({
      data: response([], 25, 4, 10),
      request: new Request("http://localhost"),
      response: new Response(),
    });

    await renderDeliveryRoute({
      initialEntry: "/deliveries?page=4&pageSize=10",
    });

    await expect(
      screen.findByText("0 of 25 loads on this page")
    ).resolves.toBeInTheDocument();

    expect(
      screen.getByRole("button", { name: "Go to first page" })
    ).toBeEnabled();

    expect(
      screen.getByRole("button", { name: "Go to previous page" })
    ).toBeEnabled();
  });

  it("opens a delivery while carrying the current list filters", async () => {
    vi.spyOn(Deliveries, "list").mockResolvedValue({
      data: response([delivery], 1),
      request: new Request("http://localhost"),
      response: new Response(),
    });

    const user = userEvent.setup();

    const { router } = await renderDeliveryRoute({
      initialEntry: "/deliveries?search=LOAD&page=2&pageSize=25&status=active",
    });

    await expect(
      screen.findByRole("link", { name: "LOAD-1" })
    ).resolves.toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: /^History/u }));

    await waitFor(() => {
      expect(router.state.location.search).toMatchObject({
        page: 1,
        pageSize: 25,
        search: "LOAD",
        status: "history",
      });
    });

    await user.click(screen.getByRole("link", { name: "LOAD-1" }));

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/deliveries/delivery-1");

      expect(router.state.location.search).toMatchObject({
        page: 1,
        pageSize: 25,
        search: "LOAD",
        status: "history",
      });
    });

    router.history.back();

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/deliveries");

      expect(router.state.location.search).toMatchObject({
        page: 1,
        pageSize: 25,
        search: "LOAD",
        status: "history",
      });
    });
  });

  it("preserves a focused load link when background list data changes", async () => {
    vi.spyOn(Deliveries, "list").mockResolvedValue({
      data: response([delivery], 1),
      request: new Request("http://localhost"),
      response: new Response(),
    });

    const { queryClient } = await renderDeliveryRoute({
      initialEntry: "/deliveries",
    });

    const loadLink = await screen.findByRole("link", { name: "LOAD-1" });
    loadLink.focus();
    expect(document.activeElement).toBe(loadLink);

    queryClient.setQueryData(
      deliveriesKeys.list({
        organizationId: "organization-1",
        query: {
          ...deliveryListSearchSchema.parse({}),
          status: "ongoing" as const,
        },
      }),
      response([delivery], 2)
    );

    await screen.findByText("Showing 1–1 of 2 loads");
    expect(screen.getByRole("link", { name: "LOAD-1" })).toBe(loadLink);
    expect(document.activeElement).toBe(loadLink);
  });

  it("shows the status, the driver's open request, the next stop and how late it is", async () => {
    // Window labels are relative to now, so the clock is pinned. Only `Date`
    // is faked, leaving the wait-for helpers on real timers.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-09-30T12:00:00Z"));

    const deliveryWithDetails = {
      ...delivery,
      customer: {
        id: "11111111-1111-4111-8111-111111111111",
        name: "Acme Logistics",

        archivedAt: null,
      },
      currentRequest: {
        email: "driver-with-a-long-address@regional-carrier.example",
        expired: false,
        id: "request-1",
        state: "pending" as const,
        driverName: null,
        driverPhone: null,
        rosterDriverName: null,
      },
      loadNumber: "LOAD-2026-VERY-LONG-REFERENCE-42",
      nextStop: {
        appointmentEnd: "2026-09-24T08:30:00.000Z",
        appointmentStart: "2026-09-24T07:00:00.000Z",
        id: "stop-1",
        locationName: "Skopje Distribution Center",
        type: "pickup" as const,
        position: 0,
        timeZone: "Europe/Skopje",
        arrivedAt: null,
        departedAt: null,
      },
      status: "awaiting_driver" as const,
      stopProgress: { completed: 0, total: 2 },
    };

    vi.spyOn(Deliveries, "list").mockResolvedValue({
      data: response([deliveryWithDetails], 1),
      request: new Request("http://localhost"),
      response: new Response(),
    });

    // Comfortable rows carry the second lines: the request and the stop name.
    await renderDeliveryRoute({ initialEntry: "/deliveries?rows=comfortable" });

    await expect(
      screen.findByText("LOAD-2026-VERY-LONG-REFERENCE-42")
    ).resolves.toBeInTheDocument();

    const row = screen.getByRole("row", { name: /LOAD-2026-VERY-LONG/u });

    expect(row.textContent).toMatch(
      /(?=.*Waiting for driver)(?=.*driver-with-a-long-address@regional-carrier\.example)(?=.*Awaiting reply)(?=.*Skopje Distribution Center)/su
    );

    // Lateness counts from the window's end.
    expect(row).toHaveTextContent("Pickup late 6 d");
  });

  it("does not present a cancelled delivery's remaining stop as an upcoming appointment", async () => {
    vi.spyOn(Deliveries, "list").mockResolvedValue({
      data: response(
        [
          {
            ...delivery,
            status: "cancelled",
            nextStop: {
              id: "stop-1",
              locationName: "Cancelled destination",
              type: "dropoff" as const,
              position: 0,
              appointmentStart: "2026-09-24T07:00:00.000Z",
              appointmentEnd: null,
              timeZone: "UTC",
              arrivedAt: null,
              departedAt: null,
            },
          },
        ],
        1
      ),
      request: new Request("http://localhost"),
      response: new Response(),
    });

    await renderDeliveryRoute({ initialEntry: "/deliveries?status=history" });
    await screen.findByText("LOAD-1");
    expect(screen.queryByText("Cancelled destination")).not.toBeInTheDocument();
  });

  it("does not show the previous organization's rows while the new list loads", async () => {
    const pendingResult =
      Promise.withResolvers<
        Awaited<ReturnType<typeof Deliveries.list<true>>>
      >();

    vi.spyOn(Deliveries, "list")
      .mockResolvedValueOnce({
        data: response([{ ...delivery, loadNumber: "ORG-1-LOAD" }], 1),
        request: new Request("http://localhost"),
        response: new Response(),
      })
      .mockReturnValueOnce(pendingResult.promise);

    const { rerenderOrganization } = await renderDeliveryRoute({
      initialEntry: "/deliveries",
    });

    await expect(screen.findByText("ORG-1-LOAD")).resolves.toBeInTheDocument();

    rerenderOrganization("organization-2");

    await waitFor(() => {
      expect(screen.queryByText("ORG-1-LOAD")).not.toBeInTheDocument();
      expect(Deliveries.list).toHaveBeenCalledTimes(2);

      expect(screen.getByRole("table").closest("[aria-busy]")).toHaveAttribute(
        "aria-busy",
        "true"
      );
    });

    pendingResult.resolve({
      data: response([{ ...delivery, loadNumber: "ORG-2-LOAD" }], 1),
      request: new Request("http://localhost"),
      response: new Response(),
    });

    await expect(screen.findByText("ORG-2-LOAD")).resolves.toBeInTheDocument();
  });

  it("does not show rows from the previous status while a filter loads", async () => {
    const pendingResult =
      Promise.withResolvers<
        Awaited<ReturnType<typeof Deliveries.list<true>>>
      >();

    vi.spyOn(Deliveries, "list")
      .mockResolvedValueOnce({
        data: response([{ ...delivery, loadNumber: "ACTIVE-LOAD" }], 1),
        request: new Request("http://localhost"),
        response: new Response(),
      })
      .mockReturnValueOnce(pendingResult.promise);

    const user = userEvent.setup();
    await renderDeliveryRoute({ initialEntry: "/deliveries?status=active" });
    await expect(screen.findByText("ACTIVE-LOAD")).resolves.toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: /^History/u }));

    await waitFor(() => {
      expect(Deliveries.list).toHaveBeenCalledTimes(2);
      expect(screen.queryByText("ACTIVE-LOAD")).not.toBeInTheDocument();

      expect(screen.getByRole("table").closest("[aria-busy]")).toHaveAttribute(
        "aria-busy",
        "true"
      );
    });

    pendingResult.resolve({
      data: response([{ ...delivery, loadNumber: "COMPLETED-LOAD" }], 1),
      request: new Request("http://localhost"),
      response: new Response(),
    });

    await expect(
      screen.findByText("COMPLETED-LOAD")
    ).resolves.toBeInTheDocument();
  });

  it("offers clear filters for unmatched rows and retry for a load error", async () => {
    vi.spyOn(Deliveries, "list")
      .mockResolvedValueOnce({
        data: response([], 0),
        request: new Request("http://localhost"),
        response: new Response(),
      })
      .mockResolvedValueOnce({
        data: response([], 0),
        request: new Request("http://localhost"),
        response: new Response(),
      });

    const user = userEvent.setup();

    const { router } = await renderDeliveryRoute({
      initialEntry: "/deliveries?search=missing&page=3&status=active",
    });

    await expect(
      screen.findByText("No matching loads")
    ).resolves.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Clear filters" }));

    await waitFor(() => {
      expect(router.state.location.search).toMatchObject({
        page: 1,
        search: "",
        status: "ongoing",
      });
    });

    // Nothing left to filter and no loads at all: the board's first run.
    await expect(
      screen.findByText("No loads on the board yet")
    ).resolves.toBeInTheDocument();
  });

  it("retries a failed list request", async () => {
    vi.spyOn(Deliveries, "list")
      .mockRejectedValueOnce(new Error("Network unavailable"))
      .mockResolvedValueOnce({
        data: response([], 0),
        request: new Request("http://localhost"),
        response: new Response(),
      });

    const user = userEvent.setup();
    await renderDeliveryRoute({ initialEntry: "/deliveries" });

    await expect(
      screen.findByText("Couldn't load the list")
    ).resolves.toBeInTheDocument();

    await user.click(
      within(screen.getByRole("region", { name: "Loads" })).getByRole(
        "button",
        { name: "Try again" }
      )
    );

    await expect(
      screen.findByText("No loads on the board yet")
    ).resolves.toBeInTheDocument();
  });
});

function response(
  data: DeliveryListResponseDtoOutput["data"],
  total: number,
  page = 1,
  pageSize = 10,
  statusCounts: DeliveryListResponseDtoOutput["meta"]["statusCounts"] = {}
): DeliveryListResponseDtoOutput {
  return {
    data,
    meta: {
      page,
      pageCount: Math.ceil(total / pageSize),
      pageSize,
      statusCounts,
      today: { drops: 0, late: 0, onSite: 0, pickups: 0 },
      attentionCount: 0,
      closeOutCount: 0,
      snoozedCount: 0,
      total,
    },
  };
}
