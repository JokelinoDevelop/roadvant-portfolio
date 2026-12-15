import { Customers, Deliveries } from "@roadvant/api-client";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";
import { act, render, renderHook, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  deliveriesKeys,
  deliveriesQueries,
} from "../deliveries/deliveries.queries";
import { createDeliveryFixture } from "../deliveries/shared/testing/delivery-fixture";
import { useArchiveCustomer } from "./archive-customer/archive-customer.mutation";
import { customersKeys, customersQueries } from "./customers.queries";
import { useEditCustomer } from "./edit-customer/edit-customer.mutation";
import {
  asListItem,
  customerFixture,
  sdkResult,
} from "./test-utils/customer-fixture";

type MountedDeliveryProps = {
  action: "rename" | "archive";
};

function MountedDelivery({ action }: MountedDeliveryProps) {
  const detail = useQuery(deliveriesQueries.detail("one", "delivery"));
  const edit = useEditCustomer("one");
  const archive = useArchiveCustomer("one");

  return (
    <>
      <button
        type="button"
        onClick={() => {
          if (action === "rename") {
            edit.mutate({
              customerId: customerFixture.id,
              body: { name: "Renamed" },
            });
          } else {
            archive.mutate({ customerId: customerFixture.id });
          }
        }}
      >
        Apply customer change
      </button>
      {detail.data ? (
        <>
          <p>{detail.data.customer.name}</p>
          <output>
            {detail.data.customer.archivedAt
              ? "Archived relationship retained"
              : "Active customer"}
          </output>
        </>
      ) : null}
    </>
  );
}

describe("customer query isolation and invalidation", () => {
  afterEach(() => vi.restoreAllMocks());

  it("fetches each tenant separately without previous-tenant placeholders", async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    const params = {
      page: 1,
      pageSize: 10,
      search: "",
      status: "active" as const,
    };

    vi.spyOn(Customers, "list").mockResolvedValue(
      sdkResult({
        data: [asListItem(customerFixture)],
        meta: { page: 1, pageSize: 10, total: 1, pageCount: 1 },
      })
    );

    await client.query(customersQueries.list("one", params));

    expect(
      client.getQueryData(customersKeys.list("two", params))
    ).toBeUndefined();

    await client.query(customersQueries.list("two", params));
    expect(Customers.list).toHaveBeenCalledTimes(2);
  });

  it.each(["rename", "archive"] as const)(
    "refreshes a mounted delivery after customer %s",
    async (action) => {
      const user = userEvent.setup();
      let customer = customerFixture;

      // oxlint-disable-next-line vitest/prefer-mock-promise-shorthand -- Read the changing HTTP state on each refetch.
      vi.spyOn(Deliveries, "get").mockImplementation(() =>
        Promise.resolve(
          sdkResult({
            ...createDeliveryFixture(),
            customer,
          })
        )
      );

      vi.spyOn(Customers, "update").mockImplementation(() => {
        customer = { ...customer, name: "Renamed" };

        return Promise.resolve(sdkResult(customer));
      });

      vi.spyOn(Customers, "archive").mockImplementation(() => {
        customer = { ...customer, archivedAt: customer.updatedAt };

        return Promise.resolve(sdkResult(customer));
      });

      const client = new QueryClient();

      render(
        <QueryClientProvider client={client}>
          <MountedDelivery action={action} />
        </QueryClientProvider>
      );

      await screen.findByText("Acme Logistics");

      await user.click(
        screen.getByRole("button", { name: "Apply customer change" })
      );

      await screen.findByText(
        action === "rename" ? "Renamed" : "Archived relationship retained"
      );

      expect(Deliveries.get).toHaveBeenCalledTimes(2);
    }
  );

  it("invalidates delivery lists and details only in the renamed customer organization", async () => {
    const client = new QueryClient();
    const oneList = [...deliveriesKeys.organizationLists("one"), {}];
    const twoList = [...deliveriesKeys.organizationLists("two"), {}];
    const oneDetail = deliveriesKeys.detail("one", "delivery");
    const twoDetail = deliveriesKeys.detail("two", "delivery");

    const oneCustomerList = customersKeys.list("one", { page: 1 });
    const twoCustomerList = customersKeys.list("two", { page: 1 });
    const oneSelector = customersKeys.infiniteList("one", "");
    const twoSelector = customersKeys.infiniteList("two", "");

    for (const key of [
      oneList,
      twoList,
      oneDetail,
      twoDetail,
      oneCustomerList,
      twoCustomerList,
    ]) {
      client.setQueryData(key, { name: "Old" });
    }

    for (const key of [oneSelector, twoSelector]) {
      client.setQueryData(key, {
        pages: [
          {
            data: [asListItem(customerFixture)],
            meta: { page: 1, pageSize: 20, total: 1, pageCount: 1 },
          },
        ],
        pageParams: [1],
      });
    }

    vi.spyOn(Customers, "update").mockResolvedValue(
      sdkResult({ ...customerFixture, name: "Renamed" })
    );

    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );

    const { result } = renderHook(() => useEditCustomer("one"), { wrapper });

    await act(async () => {
      await result.current.mutateAsync({
        customerId: customerFixture.id,
        body: { name: "Renamed" },
      });
    });

    expect({
      deliveryList: client.getQueryState(oneList)?.isInvalidated,
      deliveryDetail: client.getQueryState(oneDetail)?.isInvalidated,
      customerList: client.getQueryState(oneCustomerList)?.isInvalidated,
      customerSelector: client.getQueryState(oneSelector)?.isInvalidated,
    }).toStrictEqual({
      deliveryList: true,
      deliveryDetail: true,
      customerList: true,
      customerSelector: true,
    });

    expect({
      deliveryList: client.getQueryState(twoList)?.isInvalidated,
      deliveryDetail: client.getQueryState(twoDetail)?.isInvalidated,
      customerList: client.getQueryState(twoCustomerList)?.isInvalidated,
      customerSelector: client.getQueryState(twoSelector)?.isInvalidated,
    }).toStrictEqual({
      deliveryList: false,
      deliveryDetail: false,
      customerList: false,
      customerSelector: false,
    });

    expect(
      client.getQueryData(customersKeys.detail("one", customerFixture.id))
    ).toMatchObject({ name: "Renamed" });
  });
});
