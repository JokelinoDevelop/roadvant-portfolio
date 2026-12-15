import { ApiError, Customers, Teams } from "@roadvant/api-client";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  asListItem,
  customerFixture,
  sdkResult,
} from "./test-utils/customer-fixture";
import { renderCustomerRoute } from "./test-utils/render-customer-route";

describe("customer directory workflows", () => {
  beforeEach(() => {
    vi.spyOn(window, "scrollTo").mockImplementation(() => {});

    vi.spyOn(Customers, "list").mockResolvedValue(
      sdkResult({
        data: [asListItem(customerFixture)],
        meta: { page: 1, pageSize: 10, total: 1, pageCount: 1 },
      })
    );

    vi.spyOn(Customers, "create").mockResolvedValue(sdkResult(customerFixture));
    vi.spyOn(Customers, "update").mockResolvedValue(sdkResult(customerFixture));

    vi.spyOn(Customers, "archive").mockResolvedValue(
      sdkResult({ ...customerFixture, archivedAt: customerFixture.updatedAt })
    );

    vi.spyOn(toast, "error").mockReturnValue("");
    vi.spyOn(toast, "success").mockReturnValue("");
  });

  afterEach(() => vi.restoreAllMocks());

  it("searches and changes archive view through URL state with page reset", async () => {
    const user = userEvent.setup();

    const { router } = await renderCustomerRoute({
      initialEntry: "/customers?page=3",
    });

    await user.type(await screen.findByRole("searchbox"), "Acme");

    await waitFor(() =>
      expect(router.state.location.search).toMatchObject({
        page: 1,
        search: "Acme",
      })
    );

    await user.click(screen.getByRole("tab", { name: /^Archived/u }));

    await waitFor(() =>
      expect(Customers.list).toHaveBeenCalledWith(
        expect.objectContaining({
          query: expect.objectContaining({
            status: "archived",
            page: 1,
            search: "Acme",
          }),
        })
      )
    );
  });

  it("lists the customers on no team from their tab, for an organization that uses teams", async () => {
    const user = userEvent.setup();

    vi.spyOn(Teams, "list").mockResolvedValue(
      sdkResult({
        data: [
          {
            id: "33333333-3333-4333-8333-333333333333",
            name: "Retail desk",
            memberCount: 1,
            customerCount: 1,
          },
        ],
      })
    );

    const { router } = await renderCustomerRoute({
      initialEntry: "/customers?page=2",
    });

    await user.click(await screen.findByRole("tab", { name: /^No team/u }));

    await waitFor(() =>
      expect(Customers.list).toHaveBeenCalledWith(
        expect.objectContaining({
          query: expect.objectContaining({
            page: 1,
            pageSize: 10,
            status: "active",
            withoutTeam: "true",
          }),
        })
      )
    );

    expect(router.state.location.search).toMatchObject({ withoutTeam: true });
  });

  it("adds a customer, retaining values on failure, and opens its page", async () => {
    const user = userEvent.setup();

    vi.mocked(Customers.create).mockRejectedValueOnce(
      new ApiError("Creation failed", 500)
    );

    const { router } = await renderCustomerRoute();

    await user.click(
      await screen.findByRole("button", { name: "Add customer" })
    );

    const dialog = within(screen.getByRole("dialog"));
    await user.type(dialog.getByLabelText("Company name"), "New customer");
    await user.type(dialog.getByLabelText("Email"), "new@customer.test");
    await user.click(dialog.getByRole("button", { name: "Add customer" }));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Creation failed")
    );

    expect(dialog.getByLabelText("Company name")).toHaveValue("New customer");
    await user.click(dialog.getByRole("button", { name: "Add customer" }));

    await waitFor(() =>
      expect(Customers.create).toHaveBeenLastCalledWith({
        headers: { "Idempotency-Key": expect.any(String) },
        body: {
          name: "New customer",
          email: "new@customer.test",
          phone: "",
          notes: "",
          detentionFreeMinutes: null,
          detentionRateCents: null,
          billingAddress: "",
          paymentTermsDays: null,
          creditLimitCents: null,
          creditLimitCurrency: null,
        },
        throwOnError: true,
      })
    );

    await waitFor(() =>
      expect(router.state.location.pathname).toBe(
        `/customers/${customerFixture.id}`
      )
    );
  });

  it("starts with an empty draft after cancelling customer creation", async () => {
    const user = userEvent.setup();
    await renderCustomerRoute();

    await user.click(
      await screen.findByRole("button", { name: "Add customer" })
    );

    const dialog = within(screen.getByRole("dialog"));
    await user.type(dialog.getByLabelText("Company name"), "Discarded draft");
    await user.click(dialog.getByRole("button", { name: "Cancel" }));

    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    );

    await user.click(screen.getByRole("button", { name: "Add customer" }));

    expect(
      within(screen.getByRole("dialog")).getByLabelText("Company name")
    ).toHaveValue("");

    expect(Customers.create).not.toHaveBeenCalled();
  });

  it("disables only the customer being archived while its write is pending", async () => {
    const user = userEvent.setup();

    const other = {
      ...customerFixture,
      id: "22222222-2222-4222-8222-222222222222",
      name: "Northstar",
    };

    vi.mocked(Customers.list).mockResolvedValue(
      sdkResult({
        data: [customerFixture, other].map(asListItem),
        meta: { page: 1, pageSize: 10, total: 2, pageCount: 1 },
      })
    );

    let finish: (
      result: ReturnType<typeof sdkResult<typeof customerFixture>>
    ) => void;

    // oxlint-disable-next-line promise/avoid-new -- Keep the HTTP boundary pending to verify per-entity write state.
    const pending = new Promise<
      ReturnType<typeof sdkResult<typeof customerFixture>>
    >((resolve) => {
      finish = resolve;
    });

    vi.mocked(Customers.archive).mockReturnValue(pending);
    await renderCustomerRoute();

    await chooseRowAction(user, "Acme Logistics", "Archive customer");

    await user.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: "Archive customer",
      })
    );

    await waitFor(() =>
      expect(Customers.archive).toHaveBeenCalledWith({
        path: { id: customerFixture.id },
        throwOnError: true,
      })
    );

    expect(
      screen.getByRole("button", {
        name: "More actions for Acme Logistics",
        hidden: true,
      })
    ).toBeDisabled();

    expect(
      screen.getByRole("button", {
        name: "More actions for Northstar",
        hidden: true,
      })
    ).toBeEnabled();

    act(() => {
      finish(
        sdkResult({ ...customerFixture, archivedAt: customerFixture.updatedAt })
      );
    });

    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    );
  });

  it("prevents unchanged updates, including values reverted to their defaults", async () => {
    const user = userEvent.setup();
    await renderCustomerRoute();

    await chooseRowAction(user, "Acme Logistics", "Edit customer");

    const dialog = within(screen.getByRole("dialog"));
    const save = dialog.getByRole("button", { name: "Save" });
    const name = dialog.getByLabelText("Company name");
    expect(save).toBeDisabled();
    await user.type(name, " updated");
    expect(save).toBeEnabled();
    await user.clear(name);
    await user.type(name, customerFixture.name);
    expect(save).toBeDisabled();
    await user.type(name, "{Enter}");
    expect(Customers.update).not.toHaveBeenCalled();

    await user.clear(dialog.getByLabelText("Email"));
    await user.click(save);

    await waitFor(() =>
      expect(Customers.update).toHaveBeenCalledWith(
        expect.objectContaining({
          path: { id: customerFixture.id },
          body: expect.objectContaining({ email: "" }),
        })
      )
    );
  });

  it("edits optional fields and archives through the real dialogs", async () => {
    const user = userEvent.setup();
    await renderCustomerRoute();

    await chooseRowAction(user, "Acme Logistics", "Edit customer");

    let dialog = within(screen.getByRole("dialog"));
    await user.clear(dialog.getByLabelText("Email"));
    await user.click(dialog.getByRole("button", { name: "Save" }));

    await waitFor(() =>
      expect(Customers.update).toHaveBeenCalledWith(
        expect.objectContaining({
          path: { id: customerFixture.id },
          body: expect.objectContaining({ email: "" }),
        })
      )
    );

    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    );

    await chooseRowAction(user, "Acme Logistics", "Archive customer");

    dialog = within(screen.getByRole("dialog"));
    await user.click(dialog.getByRole("button", { name: "Archive customer" }));

    await waitFor(() =>
      expect(Customers.archive).toHaveBeenCalledWith({
        path: { id: customerFixture.id },
        throwOnError: true,
      })
    );
  });

  it("retains an archived customer on restore failure and refreshes both views after retry", async () => {
    const user = userEvent.setup();
    let archived = true;

    vi.mocked(Customers.list).mockImplementation((options) =>
      Promise.resolve(
        sdkResult({
          data:
            (options?.query?.status === "archived") === archived
              ? [
                  asListItem({
                    ...customerFixture,
                    archivedAt: archived ? customerFixture.updatedAt : null,
                  }),
                ]
              : [],
          meta: {
            page: 1,
            pageSize: 10,
            total: (options?.query?.status === "archived") === archived ? 1 : 0,
            pageCount: 1,
          },
        })
      )
    );

    vi.spyOn(Customers, "unarchive")
      .mockRejectedValueOnce(new ApiError("Restore failed", 500))
      .mockImplementation(() => {
        archived = false;

        return Promise.resolve(sdkResult(customerFixture));
      });

    await renderCustomerRoute();
    await screen.findByText("No customers yet");
    await user.click(screen.getByRole("tab", { name: /^Archived/u }));

    await chooseRowAction(user, "Acme Logistics", "Unarchive customer");

    expect(Customers.unarchive).not.toHaveBeenCalled();

    await user.click(
      within(screen.getByRole("dialog")).getByRole("button", { name: "Cancel" })
    );

    expect(Customers.unarchive).not.toHaveBeenCalled();

    await chooseRowAction(user, "Acme Logistics", "Unarchive customer");

    await user.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: "Unarchive customer",
      })
    );

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Restore failed")
    );

    const retry = within(screen.getByRole("dialog")).getByRole("button", {
      name: "Unarchive customer",
    });

    await waitFor(() => expect(retry).toBeEnabled());
    await user.click(retry);

    await waitFor(() =>
      expect(Customers.unarchive).toHaveBeenLastCalledWith({
        path: { id: customerFixture.id },
        throwOnError: true,
      })
    );

    await screen.findByText("No archived customers");
    await user.click(screen.getByRole("tab", { name: /^Active/u }));

    await expect(
      screen.findByRole("button", { name: "More actions for Acme Logistics" })
    ).resolves.toBeEnabled();
  });
});

/** Opens a row's More menu and chooses one of its actions. */
async function chooseRowAction(
  user: ReturnType<typeof userEvent.setup>,
  customerName: string,
  action: string
) {
  await user.click(
    await screen.findByRole("button", {
      name: `More actions for ${customerName}`,
    })
  );

  await user.click(await screen.findByRole("menuitem", { name: action }));
}
