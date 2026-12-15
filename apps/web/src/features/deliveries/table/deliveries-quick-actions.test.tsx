import {
  BrokerDriverRequests,
  Deliveries,
  DeliveryActivity,
  Stops,
} from "@roadvant/api-client";
import type { DeliveryListResponseDtoOutput } from "@roadvant/api-client";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createActivityFixture } from "../shared/testing/activity-fixture";
import { createDeliveryFixture } from "../shared/testing/delivery-fixture";
import { renderDeliveryRoute } from "../shared/testing/render-delivery-route";

type ListRow = DeliveryListResponseDtoOutput["data"][number];

const nextStop = {
  appointmentEnd: null,
  appointmentStart: null,
  arrivedAt: null,
  departedAt: null,
  id: "stop-1",
  locationName: "Riverbend Foods",
  position: 0,
  timeZone: "America/Chicago",
  type: "pickup" as const,
};

function listRow(overrides: Partial<ListRow>): ListRow {
  return {
    allowedActions: [],
    attentionReasons: [],
    attentionSnoozedUntil: null,
    finalStop: null,
    carrier: null,
    rosterDriver: null,
    rateCents: null,
    carrierRateCents: null,
    driverPayCents: null,
    marginCents: null,
    truckNumber: null,
    trailerNumber: null,
    currentRequest: null,
    customer: {
      archivedAt: null,
      id: "11111111-1111-4111-8111-111111111111",
      name: "Acme Logistics",
    },
    destination: null,
    id: "delivery-1",
    loadNumber: "LOAD-1",
    nextStop,
    origin: null,
    status: "active",
    stopProgress: { completed: 0, total: 1 },
    tracking: null,
    latestCheckIn: null,
    updatedAt: "2026-09-23T10:00:00.000Z",
    ...overrides,
  };
}

function sdkResult<T>(data: T) {
  return {
    data,
    request: new Request("http://localhost"),
    response: new Response(),
  };
}

function mockList(row: ListRow) {
  vi.spyOn(Deliveries, "list").mockResolvedValue(
    sdkResult({
      data: [row],
      meta: {
        page: 1,
        pageCount: 1,
        pageSize: 10,
        statusCounts: {},
        today: { drops: 0, late: 0, onSite: 0, pickups: 0 },
        attentionCount: 0,
        closeOutCount: 0,
        snoozedCount: 0,
        total: 1,
      },
    })
  );
}

function rowFor(loadNumber: string) {
  return screen.findByRole("row", { name: new RegExp(loadNumber, "u") });
}

/** Opens the row's More menu and returns it. */
async function openRowMenu(
  user: ReturnType<typeof userEvent.setup>,
  loadNumber: string
) {
  await user.click(
    within(await rowFor(loadNumber)).getByRole("button", {
      name: `More actions for ${loadNumber}`,
    })
  );

  return screen.findByRole("menu");
}

describe("delivery row quick actions", () => {
  beforeEach(() => {
    vi.spyOn(window, "scrollTo").mockImplementation(() => {});

    vi.spyOn(DeliveryActivity, "listActivity").mockResolvedValue(
      sdkResult(createActivityFixture())
    );
  });

  afterEach(() => vi.restoreAllMocks());

  it("records an arrival at the next stop from the row", async () => {
    const user = userEvent.setup();

    const detail = createDeliveryFixture({
      allowedActions: ["record_stop_progress"],
      status: "active",
    });

    const stopId = detail.stops[0]?.id ?? "";

    mockList(
      listRow({
        allowedActions: ["record_stop_progress"],
        nextStop: { ...nextStop, id: stopId },
      })
    );

    vi.spyOn(Deliveries, "get").mockResolvedValue(sdkResult(detail));
    vi.spyOn(Stops, "setMilestone").mockResolvedValue(sdkResult(detail));

    await renderDeliveryRoute({ initialEntry: "/deliveries" });

    await user.click(
      within(await openRowMenu(user, "LOAD-1")).getByRole("menuitem", {
        name: "Record arrival",
      })
    );

    await user.click(
      await screen.findByRole("button", { name: "Record arrival now" })
    );

    await waitFor(() =>
      expect(Stops.setMilestone).toHaveBeenCalledWith(
        expect.objectContaining({
          path: { id: detail.id, stopId, type: "arrival" },
        })
      )
    );
  });

  it("invites a driver by email from a row nobody drives yet", async () => {
    const user = userEvent.setup();
    const detail = createDeliveryFixture({ status: "awaiting_driver" });

    mockList(
      listRow({ allowedActions: ["send_request"], status: "awaiting_driver" })
    );

    vi.spyOn(Deliveries, "get").mockResolvedValue(sdkResult(detail));

    vi.spyOn(BrokerDriverRequests, "sendDriverRequest").mockResolvedValue(
      sdkResult({
        request: {
          email: "driver@example.com",
          emailStatus: "queued",
          id: "request-1",
          state: "pending",
        },
      })
    );

    await renderDeliveryRoute({ initialEntry: "/deliveries" });

    await user.click(
      within(await openRowMenu(user, "LOAD-1")).getByRole("menuitem", {
        name: "Assign driver",
      })
    );

    await user.type(
      await screen.findByLabelText("Driver email"),
      "driver@example.com"
    );

    await user.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: "Send request",
      })
    );

    await waitFor(() =>
      expect(BrokerDriverRequests.sendDriverRequest).toHaveBeenCalledWith(
        expect.objectContaining({
          body: expect.objectContaining({ email: "driver@example.com" }),
          path: { id: detail.id },
        })
      )
    );
  });

  it("offers no action the delivery does not allow", async () => {
    const user = userEvent.setup();

    mockList(listRow({ allowedActions: [], status: "awaiting_driver" }));

    await renderDeliveryRoute({ initialEntry: "/deliveries" });

    const menu = await openRowMenu(user, "LOAD-1");

    for (const name of ["Send request", "Record arrival", "Record departure"]) {
      expect(
        within(menu).queryByRole("menuitem", { name })
      ).not.toBeInTheDocument();
    }

    // What needs no permission on the load itself is still offered.
    expect(
      within(menu).getByRole("menuitem", { name: "Duplicate" })
    ).toBeVisible();
  });
});
