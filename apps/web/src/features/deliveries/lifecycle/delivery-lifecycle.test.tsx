import { DeliveryActivity, ApiError, Deliveries } from "@roadvant/api-client";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { deliveriesKeys } from "../deliveries.queries";
import type { DeliveryDetail } from "../deliveries.types";
import { createActivityFixture } from "../shared/testing/activity-fixture";
import { createDeliveryFixture } from "../shared/testing/delivery-fixture";
import {
  renderDeliveryRoute,
  openDeliveryAction,
} from "../shared/testing/render-delivery-route";

function response(data: DeliveryDetail) {
  return {
    data,
    request: new Request("http://localhost"),
    response: new Response(),
  };
}

function readyDelivery() {
  const delivery = createDeliveryFixture({
    allowedActions: ["edit", "cancel", "complete", "record_stop_progress"],
  });

  return {
    ...delivery,
    stops: delivery.stops.map((stop) => ({
      ...stop,
      arrivedAt: "2026-09-24T08:00:00Z",
      departedAt: "2026-09-24T09:00:00Z",
    })),
  };
}

async function confirmAction(
  user: ReturnType<typeof userEvent.setup>,
  label: string
) {
  if (label === "Cancel load") {
    await user.click(
      await screen.findByRole("button", { name: "More load actions" })
    );

    await user.click(await screen.findByRole("menuitem", { name: label }));
  } else {
    await user.click(await screen.findByRole("button", { name: label }));
  }

  const dialog = await screen.findByRole("alertdialog");
  await user.click(within(dialog).getByRole("button", { name: label }));
}

describe("delivery lifecycle workflow", () => {
  beforeEach(() => {
    vi.spyOn(DeliveryActivity, "listActivity").mockResolvedValue({
      data: createActivityFixture(),
      request: new Request("http://localhost"),
      response: new Response(),
    });

    vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  });

  afterEach(() => vi.restoreAllMocks());

  it.each([
    ["complete", "Complete load", "completed"],
    ["cancel", "Cancel load", "cancelled"],
  ] as const)(
    "confirms %s, updates detail and invalidates only the organization's lists",
    async (action, label, status) => {
      const delivery = readyDelivery();
      vi.spyOn(Deliveries, "get").mockResolvedValue(response(delivery));

      const result = {
        ...delivery,
        status,
        allowedActions: [],
        currentRequest: null,
      };

      const write = vi
        .spyOn(Deliveries, action)
        .mockResolvedValue(response(result));

      const success = vi.spyOn(toast, "success");
      const user = userEvent.setup();
      const { queryClient, router } = await renderDeliveryRoute();

      const ownList = deliveriesKeys.list({
        organizationId: "organization-1",
        query: { page: 2, pageSize: 25, search: "LOAD", status: "active" },
      });

      const otherList = deliveriesKeys.list({
        organizationId: "organization-2",
        query: { page: 1, pageSize: 25, search: "", status: "all" },
      });

      queryClient.setQueryData(ownList, { items: [] });
      queryClient.setQueryData(otherList, { items: [] });

      await confirmAction(user, label);

      await waitFor(() =>
        expect(write).toHaveBeenCalledExactlyOnceWith({
          path: { id: "delivery-1" },
          throwOnError: true,
        })
      );

      await waitFor(() =>
        expect({
          status: queryClient.getQueryData<DeliveryDetail>(
            deliveriesKeys.detail("organization-1", "delivery-1")
          )?.status,
          ownListInvalidated: queryClient.getQueryState(ownList)?.isInvalidated,
          otherListInvalidated:
            queryClient.getQueryState(otherList)?.isInvalidated,
        }).toStrictEqual({
          status,
          ownListInvalidated: true,
          otherListInvalidated: false,
        })
      );

      await waitFor(() =>
        expect(success).toHaveBeenCalledWith(expect.stringContaining("LOAD-1"))
      );

      await waitFor(() =>
        expect({
          dialog: screen.queryByRole("alertdialog"),
          edit: screen.queryByRole("button", { name: "Edit details" }),
          action: screen.queryByRole("button", { name: label }),
        }).toStrictEqual({ dialog: null, edit: null, action: null })
      );

      expect(router.state.location.href).toBe(
        "/deliveries/delivery-1?search=LOAD&page=2&pageSize=25&status=active"
      );
    }
  );

  it("requires confirmation and dismissing it does not write", async () => {
    vi.spyOn(Deliveries, "get").mockResolvedValue(response(readyDelivery()));
    const cancel = vi.spyOn(Deliveries, "cancel");
    const user = userEvent.setup();
    await renderDeliveryRoute();

    await user.click(
      await screen.findByRole("button", { name: "More load actions" })
    );

    await user.click(
      await screen.findByRole("menuitem", { name: "Cancel load" })
    );

    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByText(/LOAD-1/u)).toBeInTheDocument();
    expect(cancel).not.toHaveBeenCalled();

    await user.click(within(dialog).getByRole("button", { name: "Keep load" }));

    expect(cancel).not.toHaveBeenCalled();
  });

  it("uses allowedActions even when local stop data looks ready", async () => {
    vi.spyOn(Deliveries, "get").mockResolvedValue(
      response({ ...readyDelivery(), allowedActions: ["cancel"] })
    );

    const complete = vi.spyOn(Deliveries, "complete");
    await renderDeliveryRoute();
    await screen.findByRole("button", { name: "More load actions" });

    expect(
      screen.queryByRole("button", { name: "Complete load" })
    ).not.toBeInTheDocument();

    expect(complete).not.toHaveBeenCalled();
  });

  it("blocks duplicate submissions and closing during a pending action", async () => {
    const delivery = readyDelivery();
    vi.spyOn(Deliveries, "get").mockResolvedValue(response(delivery));

    const pending =
      Promise.withResolvers<
        Awaited<ReturnType<typeof Deliveries.complete<true>>>
      >();

    const complete = vi
      .spyOn(Deliveries, "complete")
      .mockReturnValue(pending.promise);

    const user = userEvent.setup();
    await renderDeliveryRoute();
    await confirmAction(user, "Complete load");
    await user.keyboard("{Escape}");
    const dialog = screen.getByRole("alertdialog");

    expect(
      within(dialog).getByRole("button", { name: "Completing…" })
    ).toBeDisabled();

    expect(
      within(dialog).getByRole("button", { name: "Keep load" })
    ).toBeDisabled();

    expect(complete).toHaveBeenCalledOnce();

    pending.resolve(
      response({ ...delivery, status: "completed", allowedActions: [] })
    );

    await waitFor(() =>
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument()
    );
  });

  it("refreshes on a conflict and prevents retry when completion is no longer allowed", async () => {
    const delivery = readyDelivery();

    const get = vi
      .spyOn(Deliveries, "get")
      .mockResolvedValueOnce(response(delivery))
      .mockResolvedValue(response({ ...delivery, allowedActions: ["cancel"] }));

    const complete = vi
      .spyOn(Deliveries, "complete")
      .mockRejectedValue(
        new ApiError(
          "Every current stop must have a departure before completion",
          409
        )
      );

    vi.spyOn(toast, "error");
    const user = userEvent.setup();
    await renderDeliveryRoute();
    await confirmAction(user, "Complete load");
    await waitFor(() => expect(get).toHaveBeenCalledTimes(2));
    const dialog = screen.getByRole("alertdialog");

    await waitFor(() =>
      expect(
        within(dialog).getByRole("button", { name: "Complete load" })
      ).toBeDisabled()
    );

    expect(within(dialog).getByRole("alert")).toHaveTextContent(/departure/u);
    expect(complete).toHaveBeenCalledOnce();
  });

  it("blocks lifecycle writes when returning to a delivery with a pending details save", async () => {
    const delivery = readyDelivery();

    vi.spyOn(Deliveries, "get").mockImplementation(({ path }) =>
      Promise.resolve(
        response({
          ...delivery,
          id: path.id,
          loadNumber: path.id === "delivery-1" ? "LOAD-1" : "LOAD-2",
        })
      )
    );

    const pending =
      Promise.withResolvers<
        Awaited<ReturnType<typeof Deliveries.update<true>>>
      >();

    const update = vi
      .spyOn(Deliveries, "update")
      .mockReturnValue(pending.promise);

    const complete = vi.spyOn(Deliveries, "complete");
    const user = userEvent.setup();
    const { router } = await renderDeliveryRoute();

    await openDeliveryAction(user, "Edit load details");

    await user.type(screen.getByRole("textbox", { name: "Notes" }), " updated");
    await user.click(screen.getByRole("button", { name: "Save details" }));
    await waitFor(() => expect(update).toHaveBeenCalledOnce());

    await router.navigate({
      to: "/deliveries/$id",
      params: { id: "delivery-2" },
    });

    await screen.findByRole("link", { current: "page", name: "LOAD-2" });
    router.history.back();
    await screen.findByRole("button", { name: "Copy load number" });

    expect(
      screen.getByRole("button", { name: "Complete load" })
    ).toBeDisabled();

    expect(complete).not.toHaveBeenCalled();
    pending.resolve(response({ ...delivery, notes: "Call at gate updated" }));

    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Complete load" })
      ).toBeEnabled()
    );
  });

  it("does not restore an open delivery when an older details response arrives", async () => {
    const delivery = readyDelivery();
    vi.spyOn(Deliveries, "get").mockResolvedValue(response(delivery));

    const pending =
      Promise.withResolvers<
        Awaited<ReturnType<typeof Deliveries.update<true>>>
      >();

    const update = vi
      .spyOn(Deliveries, "update")
      .mockReturnValue(pending.promise);

    const user = userEvent.setup();
    const { queryClient } = await renderDeliveryRoute();

    await openDeliveryAction(user, "Edit load details");

    await user.type(screen.getByRole("textbox", { name: "Notes" }), " updated");
    await user.click(screen.getByRole("button", { name: "Save details" }));
    await waitFor(() => expect(update).toHaveBeenCalledOnce());
    const queryKey = deliveriesKeys.detail("organization-1", "delivery-1");

    queryClient.setQueryData(queryKey, {
      ...delivery,
      status: "completed",
      allowedActions: [],
      updatedAt: "2026-09-24T12:00:00Z",
    });

    await screen.findByText("Delivered", { exact: true });

    pending.resolve(
      response({
        ...delivery,
        notes: "Call at gate updated",
        updatedAt: "2026-09-24T11:00:00Z",
      })
    );

    await waitFor(() => expect(queryClient.isMutating()).toBe(0));

    expect(queryClient.getQueryData<DeliveryDetail>(queryKey)?.status).toBe(
      "completed"
    );

    expect(
      screen.queryByRole("button", { name: "Edit load details" })
    ).not.toBeInTheDocument();
  });

  it("blocks a stale confirmation after the action disappears during a refresh", async () => {
    const delivery = readyDelivery();

    vi.spyOn(Deliveries, "get")
      .mockResolvedValueOnce(response(delivery))
      .mockResolvedValue(
        response({ ...delivery, status: "cancelled", allowedActions: [] })
      );

    const complete = vi.spyOn(Deliveries, "complete");
    const user = userEvent.setup();
    const { queryClient } = await renderDeliveryRoute();

    await user.click(
      await screen.findByRole("button", { name: "Complete load" })
    );

    await queryClient.invalidateQueries({
      queryKey: deliveriesKeys.detail("organization-1", "delivery-1"),
    });

    const dialog = screen.getByRole("alertdialog");

    await waitFor(() =>
      expect(
        within(dialog).getByRole("button", { name: "Complete load" })
      ).toBeDisabled()
    );

    await user.click(
      within(dialog).getByRole("button", { name: "Complete load" })
    );

    expect(complete).not.toHaveBeenCalled();
  });

  it("does not retry a conflict against stale data when refreshing fails", async () => {
    const delivery = readyDelivery();

    vi.spyOn(Deliveries, "get")
      .mockResolvedValueOnce(response(delivery))
      .mockRejectedValue(new Error("Refresh failed"));

    const complete = vi
      .spyOn(Deliveries, "complete")
      .mockRejectedValue(new ApiError("Delivery changed", 409));

    vi.spyOn(toast, "error");
    const user = userEvent.setup();
    await renderDeliveryRoute();
    await confirmAction(user, "Complete load");
    const dialog = screen.getByRole("alertdialog");

    await waitFor(() =>
      expect(
        within(dialog).getByRole("button", { name: "Complete load" })
      ).toBeDisabled()
    );

    expect(
      within(dialog).getByText("Refresh this load before trying again.")
    ).toBeInTheDocument();

    await user.click(
      within(dialog).getByRole("button", { name: "Complete load" })
    );

    expect(complete).toHaveBeenCalledOnce();
  });

  it("keeps a failed confirmation retryable after a network error", async () => {
    const delivery = readyDelivery();
    vi.spyOn(Deliveries, "get").mockResolvedValue(response(delivery));

    const cancel = vi
      .spyOn(Deliveries, "cancel")
      .mockRejectedValueOnce(new Error("Connection lost"))
      .mockResolvedValue(
        response({ ...delivery, status: "cancelled", allowedActions: [] })
      );

    vi.spyOn(toast, "error");
    const user = userEvent.setup();
    await renderDeliveryRoute();
    await confirmAction(user, "Cancel load");
    const dialog = await screen.findByRole("alertdialog");

    await waitFor(() =>
      expect(within(dialog).getByRole("alert")).toHaveTextContent(
        "Connection lost"
      )
    );

    await user.click(
      within(dialog).getByRole("button", { name: "Cancel load" })
    );

    await waitFor(() => expect(cancel).toHaveBeenCalledTimes(2));

    await waitFor(() =>
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument()
    );
  });

  it("keeps an older organization's result out of the newly selected organization", async () => {
    const delivery = readyDelivery();

    const otherDelivery = {
      ...delivery,
      organizationId: "organization-2",
      loadNumber: "OTHER-LOAD",
    };

    vi.spyOn(Deliveries, "get")
      .mockResolvedValueOnce(response(delivery))
      .mockResolvedValue(response(otherDelivery));

    const pending =
      Promise.withResolvers<
        Awaited<ReturnType<typeof Deliveries.cancel<true>>>
      >();

    vi.spyOn(Deliveries, "cancel").mockReturnValue(pending.promise);
    const user = userEvent.setup();
    const { queryClient, rerenderOrganization } = await renderDeliveryRoute();
    await confirmAction(user, "Cancel load");
    rerenderOrganization("organization-2");
    await screen.findByRole("link", { current: "page", name: "OTHER-LOAD" });

    pending.resolve(
      response({ ...delivery, status: "cancelled", allowedActions: [] })
    );

    await waitFor(() =>
      expect(
        queryClient.getQueryData<DeliveryDetail>(
          deliveriesKeys.detail("organization-1", "delivery-1")
        )?.status
      ).toBe("cancelled")
    );

    expect(
      queryClient.getQueryData<DeliveryDetail>(
        deliveriesKeys.detail("organization-2", "delivery-1")
      )?.status
    ).toBe("awaiting_driver");

    expect(
      screen.getByRole("link", { current: "page", name: "OTHER-LOAD" })
    ).toBeInTheDocument();
  });
});
