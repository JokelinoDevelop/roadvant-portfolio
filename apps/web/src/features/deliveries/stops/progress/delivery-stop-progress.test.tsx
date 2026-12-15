import {
  DeliveryActivity,
  ApiError,
  Deliveries,
  Stops,
} from "@roadvant/api-client";
import type { QueryClient } from "@tanstack/react-query";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { format } from "date-fns";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { deliveriesKeys } from "../../deliveries.queries";
import type { DeliveryDetail, DeliveryStop } from "../../deliveries.types";
import { createActivityFixture } from "../../shared/testing/activity-fixture";
import { createDeliveryFixture } from "../../shared/testing/delivery-fixture";
import { renderDeliveryRoute } from "../../shared/testing/render-delivery-route";

const detailKey = deliveriesKeys.detail("organization-1", "delivery-1");

function response(data: DeliveryDetail) {
  return {
    data,
    request: new Request("http://localhost"),
    response: new Response(),
  };
}

function withStopChanges(
  delivery: DeliveryDetail,
  stopId: string,
  changes: Partial<DeliveryStop>
): DeliveryDetail {
  return {
    ...delivery,
    stops: delivery.stops.map((stop) =>
      stop.id === stopId ? { ...stop, ...changes } : stop
    ),
  };
}

function localTimeInput(type: "arrival" | "departure") {
  const milestone = type === "arrival" ? "Arrival" : "Departure";

  return screen.getByLabelText(`${milestone} time`);
}

function enterLocalTime(type: "arrival" | "departure", value: string) {
  const manual = screen.getByRole("button", { name: "Enter a time" });

  if (manual.getAttribute("aria-pressed") !== "true") {
    fireEvent.click(manual);
  }

  const [date, time] = value.split("T");

  if (!date || !time) {
    fireEvent.change(localTimeInput(type), { target: { value: "" } });

    return;
  }

  const [year, month, day] = date.split("-").map(Number);
  fireEvent.click(screen.getByRole("button", { name: `Choose ${type} date` }));

  fireEvent.change(screen.getByRole("combobox", { name: "Choose the Year" }), {
    target: { value: String(year) },
  });

  fireEvent.change(screen.getByRole("combobox", { name: "Choose the Month" }), {
    target: { value: String((month ?? 1) - 1) },
  });

  fireEvent.click(
    screen.getByRole("button", {
      name: new RegExp(`\\b${day}(?:st|nd|rd|th), ${year}`, "u"),
    })
  );

  fireEvent.change(localTimeInput(type), {
    target: { value: time.slice(0, 5) },
  });
}

function localTimeValue(type: "arrival" | "departure") {
  const date = screen.getByRole("button", {
    name: `Choose ${type} date`,
  }).textContent;

  const input = localTimeInput(type);

  if (!(input instanceof HTMLInputElement)) {
    throw new Error("Expected a time input");
  }

  return `${format(new Date(date ?? ""), "yyyy-MM-dd")}T${input.value}`;
}

function expectProgressControlsBlocked() {
  expect(
    screen.getByRole("button", { name: "Save correction" })
  ).toBeDisabled();

  expect(
    screen.getByRole("button", { name: "Clear timestamp" })
  ).toBeDisabled();
}

async function waitForDetailQueryToSettle(queryClient: QueryClient) {
  await waitFor(() =>
    expect(queryClient.getQueryState(detailKey)?.fetchStatus).toBe("idle")
  );
}

async function openProgressEditor(
  user: ReturnType<typeof userEvent.setup>,
  stopDisplayName: string,
  type: "arrival" | "departure",
  verb: "Record" | "Correct" = "Record"
) {
  await user.click(
    await screen.findByRole("button", {
      name: `More actions for ${stopDisplayName}`,
    })
  );

  await user.click(
    await screen.findByRole("menuitem", {
      name: `${verb} ${type} at ${stopDisplayName}`,
    })
  );

  return screen.findByRole("dialog");
}

describe("delivery stop progress workflow", () => {
  let detail = createDeliveryFixture();

  beforeEach(() => {
    vi.spyOn(DeliveryActivity, "listActivity").mockResolvedValue({
      data: createActivityFixture(),
      request: new Request("http://localhost"),
      response: new Response(),
    });

    detail = createDeliveryFixture({
      allowedActions: ["record_stop_progress"],
      currentRequest: null,
    });

    vi.spyOn(Deliveries, "get").mockResolvedValue(response(detail));
    vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("changes the local date from the calendar while retaining the chosen hour and minute", async () => {
    const user = userEvent.setup();
    await renderDeliveryRoute();
    await openProgressEditor(user, "Pickup", "arrival");
    enterLocalTime("arrival", "2026-09-24T09:00:12.345");

    await user.click(
      screen.getByRole("button", { name: "Choose arrival date" })
    );

    await user.click(
      screen.getByRole("button", { name: /Friday, September 25/u })
    );

    expect(localTimeValue("arrival")).toBe("2026-09-25T09:00");
  });

  it("records a stop-local arrival as UTC without changing another milestone", async () => {
    const updated = withStopChanges(detail, "stop-1", {
      arrivedAt: "2026-09-24T07:00:00Z",
    });

    const setMilestone = vi
      .spyOn(Stops, "setMilestone")
      .mockResolvedValue(response(updated));

    const success = vi.spyOn(toast, "success");
    const user = userEvent.setup();
    const { queryClient } = await renderDeliveryRoute();
    const listKey = deliveriesKeys.organizationLists("organization-1");
    queryClient.setQueryData(listKey, { marker: "current organization list" });
    vi.mocked(Deliveries.get).mockResolvedValue(response(updated));

    await openProgressEditor(user, "Pickup", "arrival");
    enterLocalTime("arrival", "2026-09-24T09:00:12.345");
    await user.click(screen.getByRole("button", { name: "Record arrival" }));

    await waitFor(() =>
      expect(setMilestone).toHaveBeenCalledWith({
        path: {
          id: "delivery-1",
          stopId: "stop-1",
          type: "arrival",
        },
        body: { value: "2026-09-24T07:00:00Z" },
        throwOnError: true,
      })
    );

    expect(setMilestone).toHaveBeenCalledOnce();

    await waitFor(() =>
      expect(
        queryClient
          .getQueryData<DeliveryDetail>(detailKey)
          ?.stops.find((stop) => stop.id === "stop-1")?.arrivedAt
      ).toBe("2026-09-24T07:00:00Z")
    );

    expect(queryClient.getQueryState(listKey)?.isInvalidated).toBeTruthy();
    expect(success).toHaveBeenCalledWith("Arrival recorded.");

    const pickupRow = screen
      .getAllByRole("listitem")
      .find((item) => item.textContent?.includes("Pickup"));

    expect(pickupRow?.textContent).toMatch(/Arrived\s*9:00 AM/u);
  });

  it("requires an explicit save for a correction", async () => {
    detail = withStopChanges(detail, "stop-1", {
      arrivedAt: "2026-09-24T07:00:12.345Z",
    });

    vi.mocked(Deliveries.get).mockResolvedValue(response(detail));

    const updated = withStopChanges(detail, "stop-1", {
      arrivedAt: "2026-09-24T07:30:00Z",
    });

    const setMilestone = vi
      .spyOn(Stops, "setMilestone")
      .mockResolvedValue(response(updated));

    const success = vi.spyOn(toast, "success");
    const user = userEvent.setup();

    await renderDeliveryRoute();
    vi.mocked(Deliveries.get).mockResolvedValue(response(updated));
    await openProgressEditor(user, "Pickup", "arrival", "Correct");
    expect(localTimeValue("arrival")).toBe("2026-09-24T09:00");

    expect(
      screen.getByRole("button", { name: "Save correction" })
    ).toBeDisabled();

    enterLocalTime("arrival", "2026-09-24T09:30:12.345");
    expect(setMilestone).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Save correction" }));

    await waitFor(() =>
      expect(setMilestone).toHaveBeenCalledWith({
        path: {
          id: "delivery-1",
          stopId: "stop-1",
          type: "arrival",
        },
        body: { value: "2026-09-24T07:30:00Z" },
        throwOnError: true,
      })
    );

    expect(success).toHaveBeenCalledWith("Arrival corrected.");

    await waitFor(() => {
      const pickupRow = screen
        .getAllByRole("listitem")
        .find((item) => item.textContent?.includes("Pickup"));

      expect(pickupRow?.textContent).toMatch(/Arrived\s*9:30 AM/u);
    });
  });

  it("requires departure to be cleared before arrival", async () => {
    detail = withStopChanges(detail, "stop-1", {
      arrivedAt: "2026-09-24T07:00:00.000Z",
      departedAt: "2026-09-24T08:00:00.000Z",
    });

    vi.mocked(Deliveries.get).mockResolvedValue(response(detail));
    const user = userEvent.setup();

    await renderDeliveryRoute();
    await openProgressEditor(user, "Pickup", "arrival", "Correct");

    expect(
      screen.getByText("Clear departure first before clearing arrival.")
    ).toBeInTheDocument();

    expect(
      screen.getByRole("button", { name: "Clear timestamp" })
    ).toBeDisabled();
  });

  it("requires confirmation before clearing a timestamp", async () => {
    detail = withStopChanges(detail, "stop-1", {
      arrivedAt: "2026-09-24T07:00:00.000Z",
      departedAt: "2026-09-24T08:00:00.000Z",
    });

    vi.mocked(Deliveries.get).mockResolvedValue(response(detail));
    const setMilestone = vi.spyOn(Stops, "setMilestone");
    const user = userEvent.setup();

    await renderDeliveryRoute();
    await openProgressEditor(user, "Pickup", "departure", "Correct");
    await user.click(screen.getByRole("button", { name: "Clear timestamp" }));
    const confirmation = within(screen.getByRole("alertdialog"));
    await user.click(confirmation.getByRole("button", { name: "Cancel" }));
    expect(setMilestone).not.toHaveBeenCalled();
  });

  it("clears only the confirmed departure timestamp", async () => {
    detail = withStopChanges(detail, "stop-1", {
      arrivedAt: "2026-09-24T07:00:00.000Z",
      departedAt: "2026-09-24T08:00:00.000Z",
    });

    vi.mocked(Deliveries.get).mockResolvedValue(response(detail));

    const departureCleared = withStopChanges(detail, "stop-1", {
      departedAt: null,
    });

    const setMilestone = vi
      .spyOn(Stops, "setMilestone")
      .mockResolvedValue(response(departureCleared));

    const user = userEvent.setup();

    await renderDeliveryRoute();
    await openProgressEditor(user, "Pickup", "departure", "Correct");
    await user.click(screen.getByRole("button", { name: "Clear timestamp" }));
    const confirmation = within(screen.getByRole("alertdialog"));

    await user.click(
      confirmation.getByRole("button", { name: "Clear departure" })
    );

    await waitFor(() => expect(setMilestone).toHaveBeenCalledOnce());

    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    );

    expect(setMilestone).toHaveBeenNthCalledWith(1, {
      path: {
        id: "delivery-1",
        stopId: "stop-1",
        type: "departure",
      },
      body: { value: null },
      throwOnError: true,
    });
  });

  it("allows clearing arrival once departure is already clear", async () => {
    detail = withStopChanges(detail, "stop-1", {
      arrivedAt: "2026-09-24T07:00:00.000Z",
      departedAt: null,
    });

    vi.mocked(Deliveries.get).mockResolvedValue(response(detail));

    const setMilestone = vi
      .spyOn(Stops, "setMilestone")
      .mockResolvedValue(
        response(withStopChanges(detail, "stop-1", { arrivedAt: null }))
      );

    const user = userEvent.setup();

    await renderDeliveryRoute();
    await openProgressEditor(user, "Pickup", "arrival", "Correct");
    await user.click(screen.getByRole("button", { name: "Clear timestamp" }));

    await user.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: "Clear arrival",
      })
    );

    await waitFor(() => expect(setMilestone).toHaveBeenCalledOnce());

    expect(setMilestone).toHaveBeenCalledWith({
      path: {
        id: "delivery-1",
        stopId: "stop-1",
        type: "arrival",
      },
      body: { value: null },
      throwOnError: true,
    });
  });

  it("preserves input after rejected writes and removes stale write access", async () => {
    const terminal = {
      ...detail,
      status: "completed" as const,
      allowedActions: [],
    };

    const get = vi.mocked(Deliveries.get);

    const setMilestone = vi
      .spyOn(Stops, "setMilestone")
      .mockRejectedValue(new ApiError("Delivery is no longer writable", 409));

    const user = userEvent.setup();

    const { queryClient } = await renderDeliveryRoute();
    get.mockResolvedValueOnce(response(terminal));
    await openProgressEditor(user, "Pickup", "arrival");
    enterLocalTime("arrival", "2026-09-24T09:15");
    await user.click(screen.getByRole("button", { name: "Record arrival" }));

    await waitFor(() => expect(setMilestone).toHaveBeenCalledOnce());
    await waitFor(() => expect(get).toHaveBeenCalledTimes(2));
    expect(localTimeValue("arrival")).toBe("2026-09-24T09:15");

    expect(
      queryClient.getQueryData<DeliveryDetail>(detailKey)?.allowedActions
    ).not.toContain("record_stop_progress");

    expect(
      screen.getByRole("button", { name: "Record arrival" })
    ).toBeDisabled();

    expect(setMilestone).toHaveBeenCalledOnce();
  });

  it("keeps write access blocked when reopening after a failed refresh", async () => {
    detail = withStopChanges(detail, "stop-1", {
      arrivedAt: "2026-09-24T07:00:00.000Z",
    });

    const get = vi.mocked(Deliveries.get);

    get
      .mockResolvedValueOnce(response(detail))
      .mockRejectedValueOnce(new ApiError("Refresh unavailable", 500))
      .mockRejectedValueOnce(new ApiError("Refresh still unavailable", 500))
      .mockResolvedValueOnce(response({ ...detail, allowedActions: [] }));

    const setMilestone = vi
      .spyOn(Stops, "setMilestone")
      .mockRejectedValue(new ApiError("Delivery is no longer writable", 409));

    const user = userEvent.setup();

    const { queryClient } = await renderDeliveryRoute();
    await openProgressEditor(user, "Pickup", "arrival", "Correct");
    enterLocalTime("arrival", "2026-09-24T09:15");
    await user.click(screen.getByRole("button", { name: "Save correction" }));

    await waitFor(() =>
      expect([
        setMilestone.mock.calls.length,
        get.mock.calls.length,
      ]).toStrictEqual([1, 2])
    );

    expect(localTimeValue("arrival")).toBe("2026-09-24T09:15");

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Could not confirm current stop progress."
    );

    expectProgressControlsBlocked();

    await user.click(screen.getByRole("button", { name: "Cancel" }));

    await user.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: "Discard changes",
      })
    );

    await openProgressEditor(user, "Pickup", "arrival", "Correct");
    expectProgressControlsBlocked();

    await user.click(
      await screen.findByRole("button", { name: "Retry refresh" })
    );

    await waitForDetailQueryToSettle(queryClient);

    if (screen.queryByRole("button", { name: "Retry refresh" })) {
      await user.click(screen.getByRole("button", { name: "Retry refresh" }));
      await waitForDetailQueryToSettle(queryClient);
    }

    await waitFor(() =>
      expect(
        queryClient
          .getQueryData<DeliveryDetail>(detailKey)
          ?.allowedActions.includes("record_stop_progress")
      ).toBeFalsy()
    );
  });

  it("refreshes after forbidden or missing-stop responses without losing input", async () => {
    const missingStop = { ...detail, stops: [] };
    const get = vi.mocked(Deliveries.get);

    const setMilestone = vi
      .spyOn(Stops, "setMilestone")
      .mockRejectedValueOnce(new ApiError("Not allowed", 403))
      .mockRejectedValueOnce(new ApiError("Stop not found", 404));

    const user = userEvent.setup();

    await renderDeliveryRoute();

    get
      .mockResolvedValueOnce(response(detail))
      .mockResolvedValueOnce(response(missingStop));

    await openProgressEditor(user, "Pickup", "arrival");
    enterLocalTime("arrival", "2026-09-24T09:20");
    await user.click(screen.getByRole("button", { name: "Record arrival" }));
    await waitFor(() => expect(setMilestone).toHaveBeenCalledOnce());
    await waitFor(() => expect(get).toHaveBeenCalledTimes(2));
    expect(localTimeValue("arrival")).toBe("2026-09-24T09:20");

    expect(
      screen.getByRole("button", { name: "Record arrival" })
    ).toBeEnabled();

    await user.click(screen.getByRole("button", { name: "Record arrival" }));
    await waitFor(() => expect(setMilestone).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(get).toHaveBeenCalledTimes(3));
    expect(localTimeValue("arrival")).toBe("2026-09-24T09:20");

    expect(screen.getByRole("alert")).toHaveTextContent(
      "This stop is no longer on the load."
    );

    expect(
      screen.getByRole("button", { name: "Record arrival" })
    ).toBeDisabled();
  });

  it("allows an explicit retry after a recoverable server failure", async () => {
    const updated = withStopChanges(detail, "stop-1", {
      arrivedAt: "2026-09-24T07:25:00.000Z",
    });

    const setMilestone = vi
      .spyOn(Stops, "setMilestone")
      .mockRejectedValueOnce(new ApiError("Server unavailable", 500))
      .mockResolvedValueOnce(response(updated));

    const user = userEvent.setup();

    await renderDeliveryRoute();
    await openProgressEditor(user, "Pickup", "arrival");
    enterLocalTime("arrival", "2026-09-24T09:25");
    await user.click(screen.getByRole("button", { name: "Record arrival" }));
    await waitFor(() => expect(setMilestone).toHaveBeenCalledOnce());
    expect(localTimeValue("arrival")).toBe("2026-09-24T09:25");
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Record arrival" }));
    await waitFor(() => expect(setMilestone).toHaveBeenCalledTimes(2));

    expect(setMilestone.mock.calls[1]?.[0].body).toStrictEqual({
      value: "2026-09-24T07:25:00Z",
    });
  });

  it("requires review when current stop facts change during editing", async () => {
    const setMilestone = vi.spyOn(Stops, "setMilestone").mockResolvedValue(
      response(
        withStopChanges(detail, "stop-1", {
          arrivedAt: "2026-09-24T06:00:12.345Z",
          departedAt: "2026-09-24T06:30:00.000Z",
          timeZone: "Europe/Helsinki",
        })
      )
    );

    const user = userEvent.setup();
    const { queryClient } = await renderDeliveryRoute();

    await openProgressEditor(user, "Pickup", "arrival");
    enterLocalTime("arrival", "2026-09-24T09:00:12.345");

    const refreshed = withStopChanges(detail, "stop-1", {
      arrivedAt: "2026-09-24T06:00:00.000Z",
      departedAt: "2026-09-24T06:30:00.000Z",
      timeZone: "Europe/Helsinki",
    });

    queryClient.setQueryData(detailKey, refreshed);

    expect(localTimeValue("arrival")).toBe("2026-09-24T09:00");

    await waitFor(() =>
      expect(screen.getByRole("dialog")).toHaveTextContent("Europe/Helsinki")
    );

    expect(
      screen.getByRole("button", { name: "Save correction" })
    ).toBeDisabled();

    expect(
      screen.getByRole("button", { name: "Review updated values" })
    ).toBeEnabled();

    await user.click(
      screen.getByRole("button", { name: "Review updated values" })
    );

    fireEvent.change(localTimeInput("arrival"), {
      target: { value: "09:01" },
    });

    expect(
      screen.getByRole("button", { name: "Save correction" })
    ).toBeEnabled();

    await user.click(screen.getByRole("button", { name: "Save correction" }));

    await waitFor(() =>
      expect(setMilestone).toHaveBeenCalledWith({
        path: {
          id: "delivery-1",
          stopId: "stop-1",
          type: "arrival",
        },
        body: { value: "2026-09-24T06:01:00Z" },
        throwOnError: true,
      })
    );
  });

  it("does not mutate another organization's cache or accept an older detail read", async () => {
    const updated = withStopChanges(detail, "stop-1", {
      arrivedAt: "2026-09-24T07:40:00.000Z",
    });

    const olderRead =
      Promise.withResolvers<Awaited<ReturnType<typeof Deliveries.get<true>>>>();

    const get = vi.mocked(Deliveries.get);

    const setMilestone = vi
      .spyOn(Stops, "setMilestone")
      .mockResolvedValue(response(updated));

    const user = userEvent.setup();
    const { queryClient } = await renderDeliveryRoute();

    const otherDetailKey = deliveriesKeys.detail(
      "organization-2",
      "delivery-1"
    );

    const otherListKey = deliveriesKeys.organizationLists("organization-2");
    const otherDetail = { marker: "organization 2 delivery" };
    const otherList = { marker: "organization 2 list" };
    queryClient.setQueryData(otherDetailKey, otherDetail);
    queryClient.setQueryData(otherListKey, otherList);
    get.mockReturnValueOnce(olderRead.promise);

    const olderRefresh = queryClient.invalidateQueries({
      queryKey: detailKey,
      exact: true,
    });

    await waitFor(() => expect(get).toHaveBeenCalledTimes(2));
    get.mockResolvedValue(response(updated));

    await openProgressEditor(user, "Pickup", "arrival");
    enterLocalTime("arrival", "2026-09-24T09:40");
    await user.click(screen.getByRole("button", { name: "Record arrival" }));
    await waitFor(() => expect(setMilestone).toHaveBeenCalledOnce());

    await waitFor(() =>
      expect(queryClient.getQueryData(detailKey)).toStrictEqual(updated)
    );

    expect(queryClient.getQueryData(otherDetailKey)).toStrictEqual(otherDetail);
    expect(queryClient.getQueryData(otherListKey)).toStrictEqual(otherList);
    expect(queryClient.getQueryState(otherListKey)?.isInvalidated).toBeFalsy();

    olderRead.resolve(
      response(withStopChanges(detail, "stop-1", { street: "older read" }))
    );

    await olderRefresh;
    expect(queryClient.getQueryData(detailKey)).toStrictEqual(updated);
  });

  it("prevents duplicate writes while pending and blocks dismissal", async () => {
    detail = withStopChanges(detail, "stop-1", {
      arrivedAt: "2026-09-24T07:00:00.000Z",
    });

    vi.mocked(Deliveries.get).mockResolvedValue(response(detail));

    const pending =
      Promise.withResolvers<
        Awaited<ReturnType<typeof Stops.setMilestone<true>>>
      >();

    const setMilestone = vi
      .spyOn(Stops, "setMilestone")
      .mockReturnValue(pending.promise);

    const user = userEvent.setup();

    await renderDeliveryRoute();
    await openProgressEditor(user, "Pickup", "arrival", "Correct");
    await user.click(screen.getByRole("button", { name: "Clear timestamp" }));
    const confirmation = within(screen.getByRole("alertdialog"));

    await user.click(
      confirmation.getByRole("button", { name: "Clear arrival" })
    );

    await waitFor(() => expect(setMilestone).toHaveBeenCalledOnce());

    expect(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: "Clear arrival",
      })
    ).toBeDisabled();

    expect(
      document.querySelector<HTMLButtonElement>(
        'button[aria-label="Close progress editor"]'
      )
    ).toBeDisabled();

    expect(
      document.querySelector<HTMLButtonElement>(
        'button[aria-label="More actions for Pickup"]'
      )
    ).toBeDisabled();

    await user.keyboard("{Escape}");
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    expect(setMilestone).toHaveBeenCalledOnce();

    pending.resolve(
      response(withStopChanges(detail, "stop-1", { arrivedAt: null }))
    );

    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    );
  });

  it("uses the exact current instant without writing until saved", async () => {
    await renderDeliveryRoute();
    const user = userEvent.setup();
    await openProgressEditor(user, "Pickup", "arrival");
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-10-25T00:30:00.123Z"));

    const updated = withStopChanges(detail, "stop-1", {
      arrivedAt: "2026-10-25T00:30:00.123Z",
    });

    const setMilestone = vi
      .spyOn(Stops, "setMilestone")
      .mockResolvedValue(response(updated));

    expect(setMilestone).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Record arrival now" }));

    await waitFor(() =>
      expect(setMilestone).toHaveBeenCalledWith({
        path: {
          id: "delivery-1",
          stopId: "stop-1",
          type: "arrival",
        },
        body: { value: "2026-10-25T00:30:00.123Z" },
        throwOnError: true,
      })
    );
  });

  it.each(["clock advances", "arrival is corrected"] as const)(
    "allows retrying current-time departure after %s",
    async (recovery) => {
      detail = withStopChanges(detail, "stop-1", {
        arrivedAt: "2026-09-24T08:00:00.000Z",
      });

      vi.mocked(Deliveries.get).mockResolvedValue(response(detail));
      const setMilestone = vi.spyOn(Stops, "setMilestone");
      const user = userEvent.setup();
      const { queryClient } = await renderDeliveryRoute();
      await openProgressEditor(user, "Pickup", "departure");
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(new Date("2026-09-24T07:59:00.123Z"));

      await user.click(
        screen.getByRole("button", { name: "Record departure now" })
      );

      expect(screen.getByRole("alert")).toHaveTextContent(
        "Departure cannot be before arrival."
      );

      expect(setMilestone).not.toHaveBeenCalled();

      let current = detail;
      let instant = "2026-09-24T07:59:00.123Z";

      if (recovery === "clock advances") {
        instant = "2026-09-24T08:01:00.123Z";
        vi.setSystemTime(new Date(instant));
      } else {
        current = withStopChanges(detail, "stop-1", {
          arrivedAt: "2026-09-24T07:00:00.000Z",
        });

        queryClient.setQueryData(detailKey, current);

        await user.click(
          await screen.findByRole("button", { name: "Review updated values" })
        );
      }

      setMilestone.mockResolvedValue(
        response(withStopChanges(current, "stop-1", { departedAt: instant }))
      );

      expect(
        screen.getByRole("button", { name: "Record departure now" })
      ).toBeEnabled();

      await user.click(
        screen.getByRole("button", { name: "Record departure now" })
      );

      await waitFor(() =>
        expect(setMilestone).toHaveBeenCalledWith({
          path: { id: "delivery-1", stopId: "stop-1", type: "departure" },
          body: { value: instant },
          throwOnError: true,
        })
      );

      expect(setMilestone).toHaveBeenCalledOnce();
    }
  );

  it("preserves unchanged timestamp precision", async () => {
    detail = withStopChanges(detail, "stop-1", {
      arrivedAt: "2026-09-24T07:00:12.345Z",
    });

    vi.mocked(Deliveries.get).mockResolvedValue(response(detail));
    const user = userEvent.setup();

    await renderDeliveryRoute();
    await openProgressEditor(user, "Pickup", "arrival", "Correct");
    const input = localTimeInput("arrival");
    expect(input).toHaveAttribute("type", "time");
    expect(input).toHaveAttribute("step", "60");
    expect(localTimeValue("arrival")).toBe("2026-09-24T09:00");

    expect(
      screen.getByRole("button", { name: "Save correction" })
    ).toBeDisabled();

    fireEvent.change(input, { target: { value: "" } });
    enterLocalTime("arrival", "2026-09-24T09:00:12.345");

    expect(
      screen.getByRole("button", { name: "Save correction" })
    ).toBeEnabled();
  });

  it("rejects a nonexistent local time during a daylight-saving gap", async () => {
    const setMilestone = vi.spyOn(Stops, "setMilestone");
    const user = userEvent.setup();
    await renderDeliveryRoute();
    await openProgressEditor(user, "Drop off", "arrival");
    enterLocalTime("arrival", "2026-03-29T02:30");
    await user.click(screen.getByRole("button", { name: "Record arrival" }));

    await expect(screen.findByRole("alert")).resolves.toHaveTextContent(
      /unambiguous/u
    );

    expect(setMilestone).not.toHaveBeenCalled();
  });

  it("rejects an ambiguous local time during a daylight-saving fold", async () => {
    const setMilestone = vi.spyOn(Stops, "setMilestone");
    const user = userEvent.setup();
    await renderDeliveryRoute();
    await openProgressEditor(user, "Drop off", "arrival");
    enterLocalTime("arrival", "2026-10-25T02:30");
    await user.click(screen.getByRole("button", { name: "Record arrival" }));

    await expect(screen.findByRole("alert")).resolves.toHaveTextContent(
      /unambiguous/u
    );

    expect(setMilestone).not.toHaveBeenCalled();
  });

  it("gates progress using the returned action rather than replace_stops", async () => {
    const stopPlanOnly: DeliveryDetail = {
      ...detail,
      allowedActions: ["replace_stops"],
    };

    const progressOnly: DeliveryDetail = {
      ...detail,
      allowedActions: ["record_stop_progress"],
    };

    vi.mocked(Deliveries.get).mockResolvedValue(response(stopPlanOnly));
    const { queryClient } = await renderDeliveryRoute();
    await screen.findByRole("button", { name: "Copy load number" });

    const user = userEvent.setup();

    await user.click(
      screen.getByRole("button", { name: "More actions for Pickup" })
    );

    expect(
      screen.queryByRole("menuitem", { name: "Record arrival at Pickup" })
    ).not.toBeInTheDocument();

    await expect(
      screen.findByRole("menuitem", { name: "Edit stop 1" })
    ).resolves.toBeInTheDocument();

    await user.keyboard("{Escape}");
    queryClient.setQueryData(detailKey, progressOnly);

    await user.click(
      screen.getByRole("button", { name: "More actions for Pickup" })
    );

    await screen.findByRole("menuitem", { name: "Record arrival at Pickup" });

    expect(
      screen.queryByRole("menuitem", { name: "Edit stop 1" })
    ).not.toBeInTheDocument();
  });

  it("asks before discarding unsaved progress changes", async () => {
    const user = userEvent.setup();
    await renderDeliveryRoute();
    await openProgressEditor(user, "Pickup", "arrival");
    enterLocalTime("arrival", "2026-09-24T09:05");
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    const discard = within(screen.getByRole("alertdialog"));
    await user.click(discard.getByRole("button", { name: "Keep editing" }));
    expect(localTimeValue("arrival")).toBe("2026-09-24T09:05");
    await user.click(screen.getByRole("button", { name: "Cancel" }));

    await user.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: "Discard changes",
      })
    );

    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    );
  });

  it("asks before discarding a manual time after switching to current time", async () => {
    const user = userEvent.setup();
    await renderDeliveryRoute();
    await openProgressEditor(user, "Pickup", "arrival");
    enterLocalTime("arrival", "2026-09-24T09:05");
    await user.click(screen.getByRole("button", { name: "Now" }));
    await user.click(screen.getByRole("button", { name: "Cancel" }));

    expect(
      within(screen.getByRole("alertdialog")).getByText(
        /discard unsaved changes/iu
      )
    ).toBeInTheDocument();
  });

  it("asks before discarding a switch from a saved time to current time", async () => {
    detail = withStopChanges(detail, "stop-1", {
      arrivedAt: "2026-09-24T07:00:00Z",
    });

    vi.mocked(Deliveries.get).mockResolvedValue(response(detail));
    const user = userEvent.setup();
    await renderDeliveryRoute();
    await openProgressEditor(user, "Pickup", "arrival", "Correct");
    await user.click(screen.getByRole("button", { name: "Now" }));
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
  });
});
