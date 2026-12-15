import { Customers } from "@roadvant/api-client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  asListItem,
  customerFixture,
  sdkResult,
} from "../test-utils/customer-fixture";
import { CustomerSelector } from "./customer-selector";

const second = {
  ...customerFixture,
  id: "22222222-2222-4222-8222-222222222222",
  name: "Northstar",
};

function page(
  data: (typeof customerFixture)[],
  current = 1,
  total = data.length
) {
  return sdkResult({
    data: data.map(asListItem),
    meta: {
      page: current,
      pageSize: 20,
      total,
      pageCount: Math.ceil(total / 20),
    },
  });
}

function renderSelector(props: {
  organizationId: string;
  value: string;
  selectedCustomer?: typeof customerFixture;
  onChange: (customer: typeof customerFixture) => void;
}) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  const tree = (next: typeof props) => (
    <QueryClientProvider client={client}>
      <CustomerSelector {...next} />
    </QueryClientProvider>
  );

  const rendered = render(tree(props));

  return { rerender: (next: typeof props) => rendered.rerender(tree(next)) };
}

function ControlledSelector() {
  const [customer, setCustomer] = useState(customerFixture);

  return (
    <CustomerSelector
      organizationId="organization-1"
      value={customer.id}
      selectedCustomer={customer}
      onChange={setCustomer}
    />
  );
}

describe("server customer selection", () => {
  afterEach(() => vi.restoreAllMocks());

  it("loads active pages and selects the full record from a later page", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn<(customer: typeof customerFixture) => void>();

    vi.spyOn(Customers, "list").mockImplementation((options) =>
      Promise.resolve(
        options?.query?.page === 2
          ? page([second], 2, 21)
          : page([customerFixture], 1, 21)
      )
    );

    renderSelector({ organizationId: "organization-1", value: "", onChange });
    await user.click(screen.getByRole("combobox", { name: "Customer" }));
    await user.click(await screen.findByRole("button", { name: "Load more" }));
    await user.click(await screen.findByRole("option", { name: /Northstar/u }));
    expect(onChange).toHaveBeenCalledWith(asListItem(second));

    expect(Customers.list).toHaveBeenCalledWith(
      expect.objectContaining({
        query: expect.objectContaining({
          page: 2,
          pageSize: 20,
          status: "active",
        }),
      })
    );
  });

  it("retains earlier results and retries a failed next page", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn<(customer: typeof customerFixture) => void>();
    let nextPageAttempts = 0;

    vi.spyOn(Customers, "list").mockImplementation((options) => {
      if (options?.query?.page === 2) {
        nextPageAttempts += 1;

        return nextPageAttempts === 1
          ? Promise.reject<ReturnType<typeof page>>(
              new Error("Next page failed")
            )
          : Promise.resolve(page([second], 2, 21));
      }

      return Promise.resolve(page([customerFixture], 1, 21));
    });

    renderSelector({ organizationId: "organization-1", value: "", onChange });
    await user.click(screen.getByRole("combobox", { name: "Customer" }));
    await user.click(await screen.findByRole("button", { name: "Load more" }));
    await screen.findByRole("alert");
    expect(screen.getByRole("option", { name: /Acme/u })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Retry" }));
    await user.click(await screen.findByRole("option", { name: /Northstar/u }));
    expect(onChange).toHaveBeenCalledWith(asListItem(second));
    expect(nextPageAttempts).toBe(2);
  });

  it("retains a selected label outside search results without a detail request", async () => {
    const user = userEvent.setup();
    vi.spyOn(Customers, "list").mockResolvedValue(page([]));
    const get = vi.spyOn(Customers, "get");
    const client = new QueryClient();

    render(
      <QueryClientProvider client={client}>
        <ControlledSelector />
      </QueryClientProvider>
    );

    expect(screen.getByRole("combobox", { name: "Customer" })).toHaveValue(
      "Acme Logistics"
    );

    await user.click(screen.getByRole("combobox", { name: "Customer" }));

    await expect(
      screen.findByText("No active customers found.")
    ).resolves.toBeInTheDocument();

    expect(get).not.toHaveBeenCalled();
  });

  it("fetches selected metadata when the selected id is outside the result page", async () => {
    vi.spyOn(Customers, "list").mockResolvedValue(page([]));
    vi.spyOn(Customers, "get").mockResolvedValue(sdkResult(customerFixture));

    renderSelector({
      organizationId: "organization-1",
      value: customerFixture.id,
      onChange: vi.fn<(customer: typeof customerFixture) => void>(),
    });

    await waitFor(() =>
      expect(screen.getByRole("combobox", { name: "Customer" })).toHaveValue(
        "Acme Logistics"
      )
    );

    expect(Customers.get).toHaveBeenCalledWith(
      expect.objectContaining({
        path: { id: customerFixture.id },
        throwOnError: true,
      })
    );
  });

  it("discards late prior-search and prior-organization results", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn<(customer: typeof customerFixture) => void>();
    let finish: (value: ReturnType<typeof page>) => void;

    // oxlint-disable-next-line promise/avoid-new -- Deliberately complete an obsolete request after a tenant switch.
    const late = new Promise<ReturnType<typeof page>>((resolve) => {
      finish = resolve;
    });

    vi.spyOn(Customers, "list").mockImplementation((options) =>
      options?.query?.search === "old" ? late : Promise.resolve(page([second]))
    );

    const { rerender } = renderSelector({
      organizationId: "organization-1",
      value: "",
      onChange,
    });

    const input = screen.getByRole("combobox", { name: "Customer" });
    await user.type(input, "old");

    await waitFor(() =>
      expect(Customers.list).toHaveBeenCalledWith(
        expect.objectContaining({
          query: expect.objectContaining({ search: "old" }),
        })
      )
    );

    await user.clear(input);
    await user.type(input, "new");

    await waitFor(() =>
      expect(Customers.list).toHaveBeenCalledWith(
        expect.objectContaining({
          query: expect.objectContaining({ search: "new" }),
        })
      )
    );

    rerender({ organizationId: "organization-2", value: "", onChange });

    act(() => {
      finish(page([customerFixture]));
    });

    await user.click(screen.getByRole("combobox", { name: "Customer" }));

    expect(
      screen.queryByRole("option", { name: /Acme/u })
    ).not.toBeInTheDocument();

    expect(onChange).not.toHaveBeenCalled();
  });
});
