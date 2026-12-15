import { Deliveries, DeliveryActivity } from "@roadvant/api-client";
import type { ActivityResponseDtoOutput } from "@roadvant/api-client";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createActivityFixture } from "../shared/testing/activity-fixture";
import { createDeliveryFixture } from "../shared/testing/delivery-fixture";
import {
  openDeliveryTab,
  renderDeliveryRoute,
} from "../shared/testing/render-delivery-route";

const removedStopEvent: ActivityResponseDtoOutput["data"][number] = {
  id: "milestone-1",
  actorId: "actor-1",
  actorName: null,
  occurredAt: "2026-09-24T10:00:00Z",
  kind: "milestone",
  stopId: "removed-stop",
  stopLabel: "Original warehouse",
  milestone: "arrival",
  oldValue: "2026-09-24T07:00:00Z",
  newValue: "2026-09-24T08:00:00Z",
};

function response(data: ActivityResponseDtoOutput) {
  return {
    data,
    request: new Request("http://localhost"),
    response: new Response(),
  };
}

/** The activity log is on the load's Activity tab. */
async function openActivityTab() {
  await openDeliveryTab(userEvent, "Activity");
}

describe("delivery activity workflow", () => {
  beforeEach(() => {
    vi.spyOn(window, "scrollTo").mockImplementation(() => {});

    vi.spyOn(Deliveries, "get").mockResolvedValue({
      data: createDeliveryFixture(),
      request: new Request("http://localhost"),
      response: new Response(),
    });
  });

  afterEach(() => vi.restoreAllMocks());

  it("requests URL activity pages without changing the list pagination or back filters", async () => {
    const list = vi
      .spyOn(DeliveryActivity, "listActivity")
      .mockImplementation((options) =>
        Promise.resolve(
          response(
            createActivityFixture(
              [
                {
                  ...removedStopEvent,
                  stopLabel: `Warehouse page ${options.query?.page}`,
                },
              ],
              {
                page: options.query?.page ?? 1,
                pageCount: 3,
                total: 21,
              }
            )
          )
        )
      );

    const user = userEvent.setup();

    const { router } = await renderDeliveryRoute({
      initialEntry:
        "/deliveries/delivery-1?page=2&pageSize=25&search=LOAD&status=active",
    });

    await openActivityTab();

    await screen.findByText("Warehouse page 1");

    expect(list).toHaveBeenCalledWith({
      path: { id: "delivery-1" },
      query: { page: 1, pageSize: 30 },
      throwOnError: true,
    });

    await user.click(screen.getByRole("button", { name: "Show older" }));

    await screen.findByText("Warehouse page 2");

    await user.click(screen.getByRole("button", { name: "Show older" }));

    await screen.findByText("Warehouse page 3");

    // Older events join the list; the newer ones stay on screen.
    expect(screen.getByText("Warehouse page 1")).toBeInTheDocument();

    expect(router.state.location.search).toMatchObject({
      page: 2,
      pageSize: 25,
      activityPage: 3,
    });

    expect(screen.queryByRole("button", { name: "Show older" })).toBeNull();

    await user.click(
      within(screen.getByRole("navigation", { name: "breadcrumb" })).getByRole(
        "link",
        { name: "Dispatch board" }
      )
    );

    expect({ ...router.state.location.search }).toStrictEqual({
      page: 2,
      pageSize: 25,
      search: "LOAD",
      status: "active",
    });
  });

  it("keeps removed-stop corrections and cleared timestamps readable from historical event data", async () => {
    vi.spyOn(DeliveryActivity, "listActivity").mockResolvedValue(
      response(
        createActivityFixture([
          removedStopEvent,
          {
            ...removedStopEvent,
            id: "milestone-2",
            milestone: "departure",
            newValue: null,
          },
        ])
      )
    );

    await renderDeliveryRoute();
    await openActivityTab();

    const activity = within(
      await screen.findByRole("region", { name: "Activity" })
    );

    await waitFor(() =>
      expect(activity.getAllByText("Original warehouse")).toHaveLength(2)
    );

    const [correction] = activity.getAllByRole("listitem");
    expect(correction).toHaveTextContent(/Arrival corrected/u);

    expect(
      correction?.querySelector('time[datetime="2026-09-24T07:00:00Z"]')
    ).toBeTruthy();

    expect(
      correction?.querySelector('time[datetime="2026-09-24T08:00:00Z"]')
    ).toBeTruthy();

    expect(activity.getAllByRole("listitem")[1]).toHaveTextContent(
      /Departure cleared/u
    );
  });

  it("reads a recorded arrival in its stop's own zone, while the event time follows the organization", async () => {
    vi.spyOn(DeliveryActivity, "listActivity").mockResolvedValue(
      response(
        createActivityFixture([
          {
            ...removedStopEvent,
            // The fixture's drop-off, observed in Europe/Skopje.
            stopId: "stop-2",
            stopLabel: "Drop off",
            oldValue: null,
            newValue: "2026-09-24T08:00:00Z",
          },
        ])
      )
    );

    await renderDeliveryRoute();
    await openActivityTab();

    const activity = within(
      await screen.findByRole("region", { name: "Activity" })
    );

    const [arrival] = await activity.findAllByRole("listitem");

    // 08:00 UTC is 10:00 at the stop; the organization falls back to UTC here.
    expect(arrival).toHaveTextContent(
      "Arrival time: Sep 24, 2026, 10:00 AM GMT+2"
    );
  });

  it("does not display the previous organization's activity while its new request is pending", async () => {
    const pending =
      Promise.withResolvers<
        Awaited<ReturnType<typeof DeliveryActivity.listActivity<true>>>
      >();

    const list = vi
      .spyOn(DeliveryActivity, "listActivity")
      .mockResolvedValueOnce(
        response(createActivityFixture([removedStopEvent]))
      )
      .mockReturnValueOnce(pending.promise);

    const { rerenderOrganization } = await renderDeliveryRoute();
    await openActivityTab();
    await screen.findByText("Original warehouse");
    rerenderOrganization("organization-2");

    // The other organization's page replaces this one, opening on its documents.
    await waitFor(() =>
      expect(screen.queryByText("Original warehouse")).not.toBeInTheDocument()
    );

    await openActivityTab();
    await waitFor(() => expect(list).toHaveBeenCalledTimes(2));
    expect(screen.queryByText("Original warehouse")).not.toBeInTheDocument();

    pending.resolve(
      response(
        createActivityFixture([
          { ...removedStopEvent, stopLabel: "Other organization warehouse" },
        ])
      )
    );

    await screen.findByText("Other organization warehouse");
  });

  it("keeps request decisions separate from email states and exposes dispatch failure details", async () => {
    const events: ActivityResponseDtoOutput["data"] = [
      {
        id: "request-event",
        actorId: null,
        actorName: null,
        occurredAt: "2026-09-24T10:00:00Z",
        kind: "driver_request",
        requestId: "request-1",
        email: "new-driver@example.com",
        action: "declined",
      },
      {
        id: "queued-event",
        actorId: null,
        actorName: null,
        occurredAt: "2026-09-24T09:00:00Z",
        kind: "email_dispatch",
        requestId: "request-1",
        status: "queued",
        failureSummary: null,
      },
      {
        id: "failed-event",
        actorId: null,
        actorName: null,
        occurredAt: "2026-09-24T08:00:00Z",
        kind: "email_dispatch",
        requestId: "request-1",
        status: "failed",
        failureSummary: "Mailbox unavailable",
      },
    ];

    vi.spyOn(DeliveryActivity, "listActivity").mockResolvedValue(
      response(createActivityFixture(events))
    );

    await renderDeliveryRoute();
    await openActivityTab();

    const activity = within(
      await screen.findByRole("region", { name: "Activity" })
    );

    await activity.findByText("new-driver@example.com");
    const [decision, queued, failed] = activity.getAllByRole("listitem");
    expect(decision).toHaveTextContent("Driver request declined");
    expect(queued).toHaveTextContent("Email queued");
    expect(failed).toHaveTextContent("Mailbox unavailable");

    expect(
      activity.queryByText(/Email sent|delivered/iu)
    ).not.toBeInTheDocument();
  });

  it("retries activity failures without replacing the delivery details", async () => {
    const list = vi
      .spyOn(DeliveryActivity, "listActivity")
      .mockRejectedValueOnce(new Error("Offline"))
      .mockResolvedValueOnce(
        response(createActivityFixture([removedStopEvent]))
      );

    const user = userEvent.setup();
    await renderDeliveryRoute();

    await openActivityTab();

    const activity = within(
      await screen.findByRole("region", { name: "Activity" })
    );

    await activity.findByText("Couldn't load activity");

    expect(
      screen.getByRole("button", { name: "Copy load number" })
    ).toBeInTheDocument();

    await user.click(activity.getByRole("button", { name: "Try again" }));
    await activity.findByText("Original warehouse");
    expect(list).toHaveBeenCalledTimes(2);
  });
});
