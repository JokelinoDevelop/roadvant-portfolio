import {
  DeliveryActivity,
  ApiError,
  Deliveries,
  Stops,
} from "@roadvant/api-client";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { deliveriesKeys } from "../deliveries.queries";
import { createActivityFixture } from "../shared/testing/activity-fixture";
import { createDeliveryFixture } from "../shared/testing/delivery-fixture";
import { renderDeliveryRoute } from "../shared/testing/render-delivery-route";

function response(data: ReturnType<typeof createDeliveryFixture>) {
  return {
    data,
    request: new Request("http://localhost"),
    response: new Response(),
  };
}

async function findStopAction(
  user: ReturnType<typeof userEvent.setup>,
  label: string
) {
  const number = Number(label.match(/stop (?<number>\d+)/u)?.groups?.number);
  const route = await screen.findByRole("region", { name: "Stops" });

  const row = await within(route).findByRole("listitem", {
    name: new RegExp(`^Stop ${number}:`, "u"),
  });

  if (!row) {
    throw new Error(`Stop ${number} is missing`);
  }

  if (screen.queryByRole("menu")) {
    await user.keyboard("{Escape}");
  }

  await user.click(
    within(row).getByRole("button", { name: /^More actions for/u })
  );

  return screen.findByRole("menuitem", { name: label });
}

/** Picks the appointment's day from the calendar behind "Other". */
async function pickDay(
  user: ReturnType<typeof userEvent.setup>,
  dayName = /Thursday, September 24th, 2026/u,
  month = "8"
) {
  await user.click(
    screen.getByRole("button", { name: /^(?:Pick another day|Other day)/u })
  );

  await user.selectOptions(
    await screen.findByRole("combobox", { name: "Choose the Year" }),
    "2026"
  );

  await user.selectOptions(
    screen.getByRole("combobox", { name: "Choose the Month" }),
    month
  );

  await user.click(screen.getByRole("button", { name: dayName }));
}

/** Switches the time to one exact appointment time and sets it, as "HH:mm". */
async function setExactTime(
  user: ReturnType<typeof userEvent.setup>,
  stopName: string,
  time: string
) {
  await user.click(
    screen.getByRole("button", { name: "Use an exact appointment time" })
  );

  fireEvent.change(screen.getByLabelText(`${stopName} appointment time`), {
    target: { value: time },
  });
}

function typeWindow(stopName: string, from: string, to: string) {
  fireEvent.change(screen.getByLabelText(`${stopName} window from`), {
    target: { value: from },
  });

  fireEvent.change(screen.getByLabelText(`${stopName} window to`), {
    target: { value: to },
  });
}

/** Picks the stop's time zone, which sits under "More details". */
async function chooseTimeZone(
  user: ReturnType<typeof userEvent.setup>,
  search: string
) {
  await user.click(screen.getByRole("button", { name: "More details" }));
  const zone = screen.getByRole("combobox", { name: "Time zone" });
  await user.clear(zone);
  await user.type(zone, search);

  await user.click(
    await screen.findByRole("option", { name: new RegExp(search, "u") })
  );
}

describe("stops on delivery details", () => {
  let detail = createDeliveryFixture();

  beforeEach(() => {
    vi.spyOn(DeliveryActivity, "listActivity").mockResolvedValue({
      data: createActivityFixture(),
      request: new Request("http://localhost"),
      response: new Response(),
    });

    detail = createDeliveryFixture({
      allowedActions: ["replace_stops"],
      currentRequest: null,
    });

    vi.spyOn(Deliveries, "get").mockResolvedValue(response(detail));
    vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  });

  afterEach(() => vi.restoreAllMocks());

  it("requires a time on a picked day before sending an API request", async () => {
    const create = vi
      .spyOn(Stops, "createStop")
      .mockResolvedValue(response(detail));

    const user = userEvent.setup();
    await renderDeliveryRoute();
    await user.click(await screen.findByRole("button", { name: "Add stop" }));
    await pickDay(user);

    await user.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: "Add stop",
      })
    );

    await expect(
      screen.findByText(/Add a window or a time/u)
    ).resolves.toBeInTheDocument();

    expect(create).not.toHaveBeenCalled();
  });

  it("keeps unsaved edits until the user explicitly discards them", async () => {
    const update = vi.spyOn(Stops, "updateStop");
    const user = userEvent.setup();
    await renderDeliveryRoute();
    await user.click(await findStopAction(user, "Edit stop 1"));

    await user.type(
      screen.getByRole("textbox", { name: "Instructions" }),
      " changed"
    );

    await user.click(screen.getByRole("button", { name: "Cancel" }));

    await user.click(
      await screen.findByRole("button", { name: "Keep editing" })
    );

    expect(screen.getByRole("textbox", { name: "Instructions" })).toHaveValue(
      "Use side entrance changed"
    );

    await user.keyboard("{Escape}");

    await user.click(
      await screen.findByRole("button", { name: "Discard changes" })
    );

    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    );

    expect(update).not.toHaveBeenCalled();
  });

  it("closes without a discard prompt after an edit is reverted", async () => {
    const user = userEvent.setup();
    await renderDeliveryRoute();
    await user.click(await findStopAction(user, "Edit stop 1"));
    const instructions = screen.getByRole("textbox", { name: "Instructions" });
    await user.type(instructions, " changed");
    await user.clear(instructions);
    await user.type(instructions, "Use side entrance");
    await user.click(screen.getByRole("button", { name: "Cancel" }));

    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    );

    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("asks before discarding a removed appointment window", async () => {
    detail = {
      ...detail,
      stops: detail.stops.map((stop) =>
        stop.id === "stop-1"
          ? { ...stop, appointmentStart: "2026-09-24T07:00:00Z" }
          : stop
      ),
    };

    vi.mocked(Deliveries.get).mockResolvedValue(response(detail));
    const user = userEvent.setup();
    await renderDeliveryRoute();
    await user.click(await findStopAction(user, "Edit stop 1"));

    await user.click(
      screen.getByRole("button", { name: "Remove appointment" })
    );

    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
  });

  it("removes a saved appointment explicitly without changing its time zone", async () => {
    const scheduled = {
      ...detail,
      stops: detail.stops.map((stop) => ({
        ...stop,
        appointmentStart: "2026-09-24T07:00:00Z",
        appointmentEnd: "2026-09-24T09:00:00Z",
      })),
    };

    vi.mocked(Deliveries.get).mockResolvedValue(response(scheduled));

    const update = vi
      .spyOn(Stops, "updateStop")
      .mockResolvedValue(response(detail));

    const user = userEvent.setup();
    await renderDeliveryRoute();
    await user.click(await findStopAction(user, "Edit stop 1"));

    await user.click(
      screen.getByRole("button", { name: "Remove appointment" })
    );

    await user.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() =>
      expect(update).toHaveBeenCalledWith({
        path: { id: "delivery-1", stopId: "stop-1" },
        body: { appointmentStart: null, appointmentEnd: null },
        throwOnError: true,
      })
    );
  });

  it("adds one stop in a dialog and refreshes the delivery without navigation", async () => {
    const [existing] = detail.stops;

    if (!existing) {
      throw new Error("Missing stop fixture");
    }

    const added = {
      ...existing,
      id: "stop-3",
      position: 2,
      locationName: "Warehouse",
      type: "dropoff" as const,
    };

    const updated = {
      ...detail,
      stops: [...detail.stops, added],
      nextStop: added,
    };

    const create = vi
      .spyOn(Stops, "createStop")
      .mockResolvedValue(response(updated));

    const replace = vi.spyOn(Stops, "replaceStops");
    const user = userEvent.setup();
    const { router, queryClient } = await renderDeliveryRoute();
    vi.mocked(Deliveries.get).mockResolvedValue(response(updated));
    await user.click(await screen.findByRole("button", { name: "Add stop" }));
    await user.click(screen.getByRole("button", { name: "Drop-off" }));

    await user.type(
      screen.getByRole("textbox", { name: "Place name" }),
      "Warehouse"
    );

    await chooseTimeZone(user, "Skopje");
    await pickDay(user);
    await setExactTime(user, "Drop-off", "09:00");

    await user.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: "Add stop",
      })
    );

    await waitFor(() => expect(create).toHaveBeenCalledOnce());

    expect(create.mock.calls[0]?.[0]).toMatchObject({
      path: { id: "delivery-1" },
      body: {
        type: "dropoff",
        locationName: "Warehouse",
        timeZone: "Europe/Skopje",
        appointmentStart: "2026-09-24T07:00:00Z",
      },
    });

    expect(create.mock.calls[0]?.[0].body).not.toHaveProperty("id");
    expect(replace).not.toHaveBeenCalled();

    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    );

    await waitFor(() =>
      expect(
        queryClient.getQueryData(
          deliveriesKeys.detail("organization-1", "delivery-1")
        )
      ).toStrictEqual(updated)
    );

    expect(router.state.location.pathname).toBe("/deliveries/delivery-1");
  });

  it("patches only changed fields even when the delivery refetches while editing", async () => {
    const precise = {
      ...detail,
      stops: detail.stops.map((stop) =>
        stop.id === "stop-1"
          ? { ...stop, appointmentStart: "2026-09-24T07:00:00.123Z" }
          : stop
      ),
    };

    vi.mocked(Deliveries.get)
      .mockResolvedValueOnce(response(precise))
      .mockResolvedValue(
        response({
          ...precise,
          stops: precise.stops.map((stop) => ({ ...stop, city: "Newer city" })),
        })
      );

    const update = vi
      .spyOn(Stops, "updateStop")
      .mockResolvedValue(response(detail));

    const user = userEvent.setup();
    const { queryClient } = await renderDeliveryRoute();
    await user.click(await findStopAction(user, "Edit stop 1"));
    await user.clear(screen.getByRole("textbox", { name: "Instructions" }));

    await queryClient.invalidateQueries({
      queryKey: deliveriesKeys.detail("organization-1", "delivery-1"),
    });

    expect(screen.getByRole("textbox", { name: "Instructions" })).toHaveValue(
      ""
    );

    await user.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() =>
      expect(update).toHaveBeenCalledWith({
        path: { id: "delivery-1", stopId: "stop-1" },
        body: { instructions: null },
        throwOnError: true,
      })
    );
  });

  it("preserves an unchanged appointment during a daylight-saving overlap when editing instructions", async () => {
    const overlap = {
      ...detail,
      stops: detail.stops.map((stop) =>
        stop.id === "stop-1"
          ? {
              ...stop,
              timeZone: "America/New_York",
              appointmentStart: "2026-11-01T05:30:00Z",
              appointmentEnd: "2026-11-01T07:30:00Z",
            }
          : stop
      ),
    };

    vi.mocked(Deliveries.get).mockResolvedValue(response(overlap));

    const update = vi
      .spyOn(Stops, "updateStop")
      .mockResolvedValue(response(overlap));

    const user = userEvent.setup();
    await renderDeliveryRoute();
    await user.click(await findStopAction(user, "Edit stop 1"));

    await user.type(
      screen.getByRole("textbox", { name: "Instructions" }),
      " updated"
    );

    await user.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() =>
      expect(update).toHaveBeenCalledWith({
        path: { id: "delivery-1", stopId: "stop-1" },
        body: { instructions: "Use side entrance updated" },
        throwOnError: true,
      })
    );
  });

  it("shows backend failures in a toast and preserves dialog values for an explicit retry", async () => {
    const error = vi.spyOn(toast, "error");

    const update = vi
      .spyOn(Stops, "updateStop")
      .mockRejectedValueOnce(
        new ApiError("This delivery cannot be edited", 409)
      )
      .mockResolvedValue(response(detail));

    const user = userEvent.setup();
    await renderDeliveryRoute();
    await user.click(await findStopAction(user, "Edit stop 1"));
    await user.clear(screen.getByRole("textbox", { name: "Place name" }));

    await user.type(
      screen.getByRole("textbox", { name: "Place name" }),
      "Updated origin"
    );

    await user.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() =>
      expect(error).toHaveBeenCalledWith("This delivery cannot be edited")
    );

    expect(screen.getByRole("textbox", { name: "Place name" })).toHaveValue(
      "Updated origin"
    );

    expect(update).toHaveBeenCalledOnce();
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(update).toHaveBeenCalledTimes(2));

    expect(update.mock.calls[0]?.[0].body).toStrictEqual({
      locationName: "Updated origin",
    });

    expect(update.mock.calls[1]?.[0].body).toStrictEqual({
      locationName: "Updated origin",
    });
  });

  it("rejects a window that ends when it starts without an API request", async () => {
    const create = vi.spyOn(Stops, "createStop");
    const user = userEvent.setup();
    await renderDeliveryRoute();
    await user.click(await screen.findByRole("button", { name: "Add stop" }));
    const dialog = within(screen.getByRole("dialog"));
    await pickDay(user);
    typeWindow("Pickup", "10:00", "10:00");

    expect(
      dialog.getByText("The window ends when it starts.")
    ).toBeInTheDocument();

    await user.click(dialog.getByRole("button", { name: "Add stop" }));

    await expect(
      dialog.findByText(/Add a window or a time/u)
    ).resolves.toBeInTheDocument();

    expect(create).not.toHaveBeenCalled();
  });

  it("saves a window that ends before it starts as running overnight, in the stop's time zone", async () => {
    const create = vi
      .spyOn(Stops, "createStop")
      .mockResolvedValue(response(detail));

    const user = userEvent.setup();
    await renderDeliveryRoute();
    await user.click(await screen.findByRole("button", { name: "Add stop" }));
    await chooseTimeZone(user, "Detroit");
    await pickDay(user);
    typeWindow("Pickup", "23:00", "01:00");

    await user.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: "Add stop",
      })
    );

    await waitFor(() => expect(create).toHaveBeenCalledOnce());

    expect(create.mock.calls[0]?.[0].body).toMatchObject({
      timeZone: "America/Detroit",
      appointmentStart: "2026-09-25T03:00:00Z",
      appointmentEnd: "2026-09-25T05:00:00Z",
    });
  });

  it("rejects a nonexistent daylight-saving time chosen with the calendar", async () => {
    const create = vi.spyOn(Stops, "createStop");
    const user = userEvent.setup();
    await renderDeliveryRoute();
    await user.click(await screen.findByRole("button", { name: "Add stop" }));
    await chooseTimeZone(user, "New York");
    await pickDay(user, /Sunday, March 8th, 2026/u, "2");
    await setExactTime(user, "Pickup", "02:30");

    await user.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: "Add stop",
      })
    );

    await expect(
      screen.findByText(/unambiguous/iu)
    ).resolves.toBeInTheDocument();

    expect(create).not.toHaveBeenCalled();
  });

  it("allows a new stop without an appointment or timezone selection", async () => {
    const create = vi
      .spyOn(Stops, "createStop")
      .mockResolvedValue(response(detail));

    const user = userEvent.setup();
    await renderDeliveryRoute();
    await user.click(await screen.findByRole("button", { name: "Add stop" }));

    await user.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: "Add stop",
      })
    );

    await waitFor(() => expect(create).toHaveBeenCalledOnce());

    expect(create.mock.calls[0]?.[0].body).toMatchObject({
      timeZone: "UTC",
      appointmentStart: null,
      appointmentEnd: null,
    });
  });

  it("keeps the editor open and locked while a save is pending", async () => {
    const pending =
      Promise.withResolvers<
        Awaited<ReturnType<typeof Stops.updateStop<true>>>
      >();

    const update = vi
      .spyOn(Stops, "updateStop")
      .mockReturnValue(pending.promise);

    const user = userEvent.setup();
    await renderDeliveryRoute();
    await user.click(await findStopAction(user, "Edit stop 1"));

    await user.type(
      screen.getByRole("textbox", { name: "Instructions" }),
      " changed"
    );

    await user.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(update).toHaveBeenCalledOnce());

    expect(
      screen.getByRole("textbox", { name: "Instructions" })
    ).toBeDisabled();

    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
    await user.keyboard("{Escape}");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    pending.resolve(response(detail));

    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    );
  });

  it("refreshes the moved stop order and retains it on failure", async () => {
    const error = vi.spyOn(toast, "error");

    const reversed = {
      ...detail,
      stops: detail.stops.map((stop) => ({
        ...stop,
        position: stop.id === "stop-2" ? 0 : 1,
      })),
    };

    const move = vi
      .spyOn(Stops, "moveStop")
      .mockResolvedValueOnce(response(reversed))
      .mockRejectedValueOnce(new Error("Connection lost"));

    const user = userEvent.setup();
    const { queryClient } = await renderDeliveryRoute();
    vi.mocked(Deliveries.get).mockResolvedValue(response(reversed));
    await user.click(await findStopAction(user, "Move stop 2 up"));

    await waitFor(() =>
      expect(move).toHaveBeenCalledWith({
        path: { id: "delivery-1", stopId: "stop-2" },
        body: { direction: "up" },
        throwOnError: true,
      })
    );

    await waitFor(() =>
      expect(
        queryClient.getQueryData(
          deliveriesKeys.detail("organization-1", "delivery-1")
        )
      ).toStrictEqual(reversed)
    );

    await user.click(await findStopAction(user, "Move stop 1 down"));
    await waitFor(() => expect(error).toHaveBeenCalledWith("Connection lost"));

    expect(
      queryClient.getQueryData(
        deliveriesKeys.detail("organization-1", "delivery-1")
      )
    ).toStrictEqual(reversed);
  });

  it("blocks overlapping row actions and reorders while allowing unrelated edits", async () => {
    const pending =
      Promise.withResolvers<Awaited<ReturnType<typeof Stops.moveStop<true>>>>();

    vi.spyOn(Stops, "moveStop").mockReturnValue(pending.promise);
    const user = userEvent.setup();
    await renderDeliveryRoute();

    await user.click(await findStopAction(user, "Move stop 2 up"));

    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "More actions for Drop off" })
      ).toBeDisabled()
    );

    expect(
      screen.getByRole("button", { name: "More actions for Pickup" })
    ).toBeEnabled();

    await expect(
      findStopAction(user, "Move stop 1 down")
    ).resolves.toHaveAttribute("aria-disabled", "true");

    pending.resolve(response(detail));
    await user.keyboard("{Escape}");

    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "More actions for Drop off" })
      ).toBeEnabled()
    );
  });

  it("prevents removing the same stop while its move is pending", async () => {
    const pending =
      Promise.withResolvers<Awaited<ReturnType<typeof Stops.moveStop<true>>>>();

    vi.spyOn(Stops, "moveStop").mockReturnValue(pending.promise);
    const remove = vi.spyOn(Stops, "removeStop");
    const user = userEvent.setup();
    await renderDeliveryRoute();
    await user.click(await findStopAction(user, "Move stop 2 up"));

    const button = screen.getByRole("button", {
      name: "More actions for Drop off",
    });

    expect(button).toBeDisabled();
    await user.click(button);
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(remove).not.toHaveBeenCalled();
    pending.resolve(response(detail));
  });

  it("explains why a stop with recorded progress cannot be removed", async () => {
    vi.mocked(Deliveries.get).mockResolvedValue(
      response({
        ...detail,
        stops: detail.stops.map((stop) =>
          stop.id === "stop-2"
            ? { ...stop, arrivedAt: "2026-09-24T07:00:00.000Z" }
            : stop
        ),
      })
    );

    const remove = vi.spyOn(Stops, "removeStop");
    const user = userEvent.setup();
    await renderDeliveryRoute();

    const item = await findStopAction(user, "Remove stop 2");
    expect(item).toHaveAttribute("aria-disabled", "true");

    expect(item).toHaveAccessibleDescription(
      "Clear the recorded arrival and departure first."
    );

    await user.click(item);
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(remove).not.toHaveBeenCalled();
  });

  it("removes only the confirmed stop and preserves the confirmation after a failure", async () => {
    const error = vi.spyOn(toast, "error");

    const updated = {
      ...detail,
      stops: detail.stops.filter((stop) => stop.id !== "stop-2"),
    };

    const remove = vi
      .spyOn(Stops, "removeStop")
      .mockRejectedValueOnce(new Error("Cannot remove stop"))
      .mockResolvedValueOnce(response(updated));

    const user = userEvent.setup();
    await renderDeliveryRoute();
    vi.mocked(Deliveries.get).mockResolvedValue(response(updated));
    await user.click(await findStopAction(user, "Remove stop 2"));
    expect(remove).not.toHaveBeenCalled();
    const dialog = within(screen.getByRole("alertdialog"));
    await user.click(dialog.getByRole("button", { name: "Remove stop" }));

    await waitFor(() =>
      expect(error).toHaveBeenCalledWith("Cannot remove stop")
    );

    expect(screen.getByRole("alertdialog")).toHaveTextContent("Drop off");
    await user.click(dialog.getByRole("button", { name: "Remove stop" }));

    await waitFor(() =>
      expect(remove).toHaveBeenCalledWith({
        path: { id: "delivery-1", stopId: "stop-2" },
        throwOnError: true,
      })
    );

    await waitFor(() =>
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument()
    );

    expect(screen.queryByText("Drop off")).not.toBeInTheDocument();
  });

  it("hides stop management when the server does not allow it", async () => {
    vi.mocked(Deliveries.get).mockResolvedValue(
      response({ ...detail, allowedActions: [], status: "completed" })
    );

    await renderDeliveryRoute();
    await screen.findByRole("button", { name: "Copy load number" });

    expect(
      screen.queryByRole("button", { name: "Add stop" })
    ).not.toBeInTheDocument();

    expect(
      screen.queryByRole("button", { name: "Edit stop 1" })
    ).not.toBeInTheDocument();
  });
});
