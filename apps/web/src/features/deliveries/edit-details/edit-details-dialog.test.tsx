import {
  DeliveryActivity,
  ApiError,
  Customers,
  Deliveries,
} from "@roadvant/api-client";
import { QueryObserver } from "@tanstack/react-query";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";

import {
  asListItem,
  customerFixture,
  sdkResult as customerSdkResult,
} from "../../customers/test-utils/customer-fixture";
import { deliveriesKeys, deliveriesQueries } from "../deliveries.queries";
import { createActivityFixture } from "../shared/testing/activity-fixture";
import { createDeliveryFixture } from "../shared/testing/delivery-fixture";
import {
  renderDeliveryRoute,
  openDeliveryAction,
} from "../shared/testing/render-delivery-route";

describe("delivery edit workflow", () => {
  let detail = createDeliveryFixture();

  beforeEach(() => {
    vi.spyOn(Customers, "list").mockResolvedValue(
      customerSdkResult({
        data: [asListItem(customerFixture)],
        meta: { page: 1, pageSize: 20, total: 1, pageCount: 1 },
      })
    );

    vi.spyOn(DeliveryActivity, "listActivity").mockResolvedValue({
      data: createActivityFixture(),
      request: new Request("http://localhost"),
      response: new Response(),
    });

    detail = createDeliveryFixture();
    vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  });

  afterEach(() => vi.restoreAllMocks());

  it("restores saved details after cancelling and reopening edits", async () => {
    vi.spyOn(Deliveries, "get").mockResolvedValue(
      customerSdkResult({ ...detail, allowedActions: ["edit"] })
    );

    const update = vi.spyOn(Deliveries, "update");
    const user = userEvent.setup();
    await renderDeliveryRoute();

    await openDeliveryAction(user, "Edit load details");

    await user.clear(screen.getByRole("textbox", { name: "Notes" }));

    await user.type(
      screen.getByRole("textbox", { name: "Notes" }),
      "Discard these notes"
    );

    await user.click(screen.getByRole("button", { name: "Cancel" }));

    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    );

    await openDeliveryAction(user, "Edit load details");

    expect(screen.getByRole("textbox", { name: "Notes" })).toHaveValue(
      detail.notes
    );

    expect(update).not.toHaveBeenCalled();
  });

  it("saves only the changed load details", async () => {
    vi.spyOn(Deliveries, "get").mockResolvedValue({
      data: { ...detail, allowedActions: ["edit", "replace_stops"] },
      request: new Request("http://localhost"),
      response: new Response(),
    });

    const update = vi.spyOn(Deliveries, "update").mockResolvedValue({
      data: { ...detail, loadNumber: "LOAD-2" },
      request: new Request("http://localhost"),
      response: new Response(),
    });

    const user = userEvent.setup();
    await renderDeliveryRoute();

    await openDeliveryAction(user, "Edit load details");

    await user.clear(screen.getByRole("textbox", { name: "Load number" }));

    await user.type(
      screen.getByRole("textbox", { name: "Load number" }),
      "LOAD-2"
    );

    await user.click(screen.getByRole("button", { name: "Save details" }));

    await waitFor(() =>
      expect(update).toHaveBeenCalledWith({
        path: { id: "delivery-1" },
        body: { loadNumber: "LOAD-2" },
        throwOnError: true,
      })
    );

    await waitFor(() =>
      expect(
        screen.queryByRole("heading", { name: "Load details" })
      ).not.toBeInTheDocument()
    );
  });

  it("keeps a dirty form through a refetch and submits only its changed reference", async () => {
    const get = vi
      .spyOn(Deliveries, "get")
      .mockResolvedValueOnce({
        data: { ...detail, allowedActions: ["edit"] },
        request: new Request("http://localhost"),
        response: new Response(),
      })
      .mockResolvedValue({
        data: {
          ...detail,
          notes: "Newer server note",
          allowedActions: ["edit"],
        },
        request: new Request("http://localhost"),
        response: new Response(),
      });

    const update = vi.spyOn(Deliveries, "update").mockResolvedValue({
      data: {
        ...detail,
        customerReference: "MY-REFERENCE",
      },
      request: new Request("http://localhost"),
      response: new Response(),
    });

    const user = userEvent.setup();
    const { queryClient } = await renderDeliveryRoute();

    await openDeliveryAction(user, "Edit load details");

    await user.clear(
      screen.getByRole("textbox", { name: "Customer reference" })
    );

    await user.type(
      screen.getByRole("textbox", { name: "Customer reference" }),
      "MY-REFERENCE"
    );

    await queryClient.invalidateQueries({
      queryKey: deliveriesKeys.detail("organization-1", "delivery-1"),
    });

    await waitFor(() => expect(get).toHaveBeenCalledTimes(2));

    expect(
      screen.getByRole("textbox", { name: "Customer reference" })
    ).toHaveValue("MY-REFERENCE");

    expect(screen.getByRole("textbox", { name: "Notes" })).toHaveValue(
      "Call at gate"
    );

    await user.click(screen.getByRole("button", { name: "Save details" }));
    await waitFor(() => expect(update).toHaveBeenCalledOnce());

    expect(update.mock.calls[0]?.[0].body).toStrictEqual({
      customerReference: "MY-REFERENCE",
    });
  });

  it("publishes saved details ahead of an older detail read", async () => {
    const olderRead =
      Promise.withResolvers<Awaited<ReturnType<typeof Deliveries.get<true>>>>();

    const get = vi
      .spyOn(Deliveries, "get")
      .mockResolvedValueOnce({
        data: { ...detail, allowedActions: ["edit"] },
        request: new Request("http://localhost"),
        response: new Response(),
      })
      .mockReturnValueOnce(olderRead.promise);

    const savedDetail = {
      ...detail,
      loadNumber: "LOAD-2",
      notes: "Changed notes",
    };

    vi.spyOn(Deliveries, "update").mockResolvedValue({
      data: savedDetail,
      request: new Request("http://localhost"),
      response: new Response(),
    });

    const user = userEvent.setup();
    const { queryClient } = await renderDeliveryRoute();
    await screen.findByRole("button", { name: "Copy load number" });

    const detailKey = deliveriesKeys.detail("organization-1", "delivery-1");

    const oldRead = queryClient.invalidateQueries({
      exact: true,
      queryKey: detailKey,
    });

    await waitFor(() => expect(get).toHaveBeenCalledTimes(2));

    await openDeliveryAction(user, "Edit load details");
    const loadNumber = screen.getByRole("textbox", { name: "Load number" });
    await user.clear(loadNumber);
    await user.type(loadNumber, "LOAD-2");
    const notes = screen.getByRole("textbox", { name: "Notes" });
    await user.clear(notes);
    await user.type(notes, "Changed notes");
    await user.click(screen.getByRole("button", { name: "Save details" }));

    await waitFor(() =>
      expect(queryClient.getQueryData(detailKey)).toMatchObject({
        loadNumber: "LOAD-2",
        notes: "Changed notes",
      })
    );

    await openDeliveryAction(user, "Edit load details");

    expect(screen.getByRole("textbox", { name: "Load number" })).toHaveValue(
      "LOAD-2"
    );

    expect(screen.getByRole("textbox", { name: "Notes" })).toHaveValue(
      "Changed notes"
    );

    olderRead.resolve({
      data: { ...detail, allowedActions: ["edit"] },
      request: new Request("http://localhost"),
      response: new Response(),
    });

    await oldRead;

    expect(queryClient.getQueryData(detailKey)).toMatchObject({
      loadNumber: "LOAD-2",
      notes: "Changed notes",
    });
  });

  it("keeps a successful save successful when the list refresh fails", async () => {
    vi.spyOn(toast, "success").mockReturnValue("");
    vi.spyOn(toast, "error").mockReturnValue("");

    vi.spyOn(Deliveries, "get").mockResolvedValue({
      data: { ...detail, allowedActions: ["edit"] },
      request: new Request("http://localhost"),
      response: new Response(),
    });

    vi.spyOn(Deliveries, "update").mockResolvedValue({
      data: { ...detail, loadNumber: "LOAD-2" },
      request: new Request("http://localhost"),
      response: new Response(),
    });

    const list = vi
      .spyOn(Deliveries, "list")
      .mockResolvedValueOnce({
        data: {
          data: [],
          meta: {
            page: 1,
            pageCount: 0,
            pageSize: 10,
            statusCounts: {},
            today: { drops: 0, late: 0, onSite: 0, pickups: 0 },
            attentionCount: 0,
            closeOutCount: 0,
            snoozedCount: 0,
            total: 0,
          },
        },
        request: new Request("http://localhost"),
        response: new Response(),
      })
      .mockRejectedValueOnce(new Error("List refresh failed"));

    const user = userEvent.setup();
    const { queryClient } = await renderDeliveryRoute();

    const listObserver = new QueryObserver(
      queryClient,
      deliveriesQueries.list("organization-1", {
        page: 1,
        pageSize: 10,
        search: "",
        status: "all",
      })
    );

    const unsubscribe = listObserver.subscribe(() => {});

    try {
      await waitFor(() => expect(list).toHaveBeenCalledOnce());

      await openDeliveryAction(user, "Edit load details");

      await user.clear(screen.getByRole("textbox", { name: "Load number" }));

      await user.type(
        screen.getByRole("textbox", { name: "Load number" }),
        "LOAD-2"
      );

      await user.click(screen.getByRole("button", { name: "Save details" }));

      await waitFor(() => expect(list).toHaveBeenCalledTimes(2));

      await waitFor(() =>
        expect(
          screen.queryByRole("heading", { name: "Load details" })
        ).not.toBeInTheDocument()
      );

      expect(toast.success).toHaveBeenCalledOnce();
      expect(toast.error).not.toHaveBeenCalled();

      expect(
        queryClient.getQueryData(
          deliveriesKeys.detail("organization-1", "delivery-1")
        )
      ).toMatchObject({ loadNumber: "LOAD-2" });
    } finally {
      unsubscribe();
    }
  });

  it("clears an optional reference with null", async () => {
    vi.spyOn(Deliveries, "get").mockResolvedValue({
      data: { ...detail, allowedActions: ["edit"] },
      request: new Request("http://localhost"),
      response: new Response(),
    });

    const update = vi.spyOn(Deliveries, "update").mockResolvedValue({
      data: { ...detail, customerReference: null },
      request: new Request("http://localhost"),
      response: new Response(),
    });

    const user = userEvent.setup();
    await renderDeliveryRoute();

    await openDeliveryAction(user, "Edit load details");

    await user.clear(
      screen.getByRole("textbox", { name: "Customer reference" })
    );

    await user.click(screen.getByRole("button", { name: "Save details" }));

    await waitFor(() =>
      expect(update).toHaveBeenCalledWith({
        path: { id: "delivery-1" },
        body: { customerReference: null },
        throwOnError: true,
      })
    );
  });

  it("toasts the backend validation message without discarding detail edits", async () => {
    vi.spyOn(toast, "error").mockReturnValue("");

    vi.spyOn(Deliveries, "get").mockResolvedValue({
      data: { ...detail, allowedActions: ["edit"] },
      request: new Request("http://localhost"),
      response: new Response(),
    });

    vi.spyOn(Deliveries, "update").mockRejectedValue(
      new ApiError("Validation failed", 400, [
        { path: "loadNumber", message: "Already used" },
      ])
    );

    const user = userEvent.setup();
    await renderDeliveryRoute();

    await openDeliveryAction(user, "Edit load details");

    await user.clear(screen.getByRole("textbox", { name: "Load number" }));

    await user.type(
      screen.getByRole("textbox", { name: "Load number" }),
      "DUPLICATE"
    );

    await user.click(screen.getByRole("button", { name: "Save details" }));

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledExactlyOnceWith("Validation failed");
    });

    expect(screen.getByRole("textbox", { name: "Load number" })).toHaveValue(
      "DUPLICATE"
    );
  });

  it("rejects a whitespace-only load number without sending an update", async () => {
    vi.spyOn(Deliveries, "get").mockResolvedValue({
      data: { ...detail, allowedActions: ["edit"] },
      request: new Request("http://localhost"),
      response: new Response(),
    });

    const update = vi.spyOn(Deliveries, "update");
    const user = userEvent.setup();
    await renderDeliveryRoute();

    await openDeliveryAction(user, "Edit load details");

    await user.clear(screen.getByRole("textbox", { name: "Load number" }));

    await user.type(
      screen.getByRole("textbox", { name: "Load number" }),
      "   "
    );

    await user.click(screen.getByRole("button", { name: "Save details" }));

    await expect(screen.findByRole("alert")).resolves.toHaveTextContent(
      "Enter a load number"
    );

    expect(update).not.toHaveBeenCalled();
  });

  it("rejects over-limit fields without sending an update", async () => {
    vi.spyOn(Deliveries, "get").mockResolvedValue({
      data: { ...detail, allowedActions: ["edit"] },
      request: new Request("http://localhost"),
      response: new Response(),
    });

    const update = vi.spyOn(Deliveries, "update");
    const user = userEvent.setup();
    await renderDeliveryRoute();

    await openDeliveryAction(user, "Edit load details");

    const loadNumber = screen.getByRole("textbox", { name: "Load number" });
    fireEvent.change(loadNumber, { target: { value: "L".repeat(101) } });
    await user.click(screen.getByRole("button", { name: "Save details" }));

    expect(update).not.toHaveBeenCalled();
    expect(loadNumber).toHaveValue("L".repeat(101));
  });

  it("closes without updating when no details changed", async () => {
    vi.spyOn(Deliveries, "get").mockResolvedValue({
      data: { ...detail, allowedActions: ["edit"] },
      request: new Request("http://localhost"),
      response: new Response(),
    });

    const update = vi.spyOn(Deliveries, "update");
    const user = userEvent.setup();
    await renderDeliveryRoute();

    await openDeliveryAction(user, "Edit load details");

    await user.click(screen.getByRole("button", { name: "Save details" }));

    expect(update).not.toHaveBeenCalled();

    expect(
      screen.queryByRole("heading", { name: "Load details" })
    ).not.toBeInTheDocument();
  });

  it("keeps the edit dialog open during a pending save", async () => {
    vi.spyOn(Deliveries, "get").mockResolvedValue({
      data: { ...detail, allowedActions: ["edit"] },
      request: new Request("http://localhost"),
      response: new Response(),
    });

    const pending =
      Promise.withResolvers<
        Awaited<ReturnType<typeof Deliveries.update<true>>>
      >();

    const update = vi
      .spyOn(Deliveries, "update")
      .mockReturnValue(pending.promise);

    const user = userEvent.setup();
    await renderDeliveryRoute();

    await openDeliveryAction(user, "Edit load details");

    await user.type(screen.getByRole("textbox", { name: "Notes" }), " updated");
    await user.click(screen.getByRole("button", { name: "Save details" }));
    await waitFor(() => expect(update).toHaveBeenCalledOnce());
    await user.keyboard("{Escape}");

    expect(
      screen.getByRole("heading", { name: "Load details" })
    ).toBeInTheDocument();

    expect(screen.getByRole("textbox", { name: "Notes" })).toHaveValue(
      "Call at gate updated"
    );

    pending.resolve({
      data: { ...detail, notes: "Call at gate updated" },
      request: new Request("http://localhost"),
      response: new Response(),
    });

    await waitFor(() =>
      expect(
        screen.queryByRole("heading", { name: "Load details" })
      ).not.toBeInTheDocument()
    );
  });

  it("keeps an archived assignment for notes-only edits and preserves a rejected replacement draft", async () => {
    const user = userEvent.setup();
    vi.spyOn(toast, "error").mockReturnValue("");

    const archivedDetail = {
      ...detail,
      customer: { ...detail.customer, archivedAt: "2026-10-07T12:00:00.000Z" },
    };

    vi.spyOn(Deliveries, "get").mockResolvedValue(
      customerSdkResult(archivedDetail)
    );

    const update = vi
      .spyOn(Deliveries, "update")
      .mockResolvedValue(
        customerSdkResult({ ...archivedDetail, notes: "New notes" })
      );

    await renderDeliveryRoute();

    await openDeliveryAction(user, "Edit load details");

    await user.clear(screen.getByRole("textbox", { name: "Notes" }));

    await user.type(
      screen.getByRole("textbox", { name: "Notes" }),
      "New notes"
    );

    await user.click(screen.getByRole("button", { name: "Save details" }));

    await waitFor(() =>
      expect(update).toHaveBeenCalledWith(
        expect.objectContaining({ body: { notes: "New notes" } })
      )
    );

    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    );

    const replacement = {
      ...customerFixture,
      id: "22222222-2222-4222-8222-222222222222",
      name: "Replacement",
    };

    vi.mocked(Customers.list).mockResolvedValue(
      customerSdkResult({
        data: [asListItem(replacement)],
        meta: { page: 1, pageSize: 20, total: 1, pageCount: 1 },
      })
    );

    update.mockRejectedValueOnce(
      new ApiError("Archived customers cannot be assigned", 409)
    );

    await openDeliveryAction(user, "Edit load details");

    await user.type(
      screen.getByRole("combobox", { name: "Customer" }),
      "Replacement"
    );

    await user.click(
      await screen.findByRole("option", { name: /Replacement/u })
    );

    await user.click(screen.getByRole("button", { name: "Save details" }));

    await waitFor(() =>
      expect(update).toHaveBeenLastCalledWith(
        expect.objectContaining({ body: { customerId: replacement.id } })
      )
    );

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        "Archived customers cannot be assigned"
      )
    );

    expect(screen.getByRole("combobox", { name: "Customer" })).toHaveValue(
      "Replacement"
    );

    expect(screen.getByRole("textbox", { name: "Notes" })).toHaveValue(
      "New notes"
    );
  });
});
