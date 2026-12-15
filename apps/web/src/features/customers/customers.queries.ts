import {
  CustomerContacts,
  CustomerLocations,
  Customers,
} from "@roadvant/api-client";
import type { CustomersControllerListData } from "@roadvant/api-client";
import {
  infiniteQueryOptions,
  keepPreviousData,
  queryOptions,
} from "@tanstack/react-query";

import type { AnalyticsDateRange } from "@/features/analytics/analytics.types";

import {
  customerViewSearch,
  toCustomerListQuery,
} from "./shared/customer-list-search";
import type { CustomerView } from "./shared/customer-list-search";

export const customersKeys = {
  all: ["customers"] as const,
  organization: (organizationId: string) =>
    [...customersKeys.all, organizationId] as const,
  lists: (organizationId: string) =>
    [...customersKeys.organization(organizationId), "list"] as const,
  list: (
    organizationId: string,
    params: NonNullable<CustomersControllerListData["query"]>
  ) => [...customersKeys.lists(organizationId), params] as const,
  viewCounts: (organizationId: string, search: string) =>
    [...customersKeys.lists(organizationId), "view-counts", search] as const,
  infiniteLists: (organizationId: string) =>
    [...customersKeys.lists(organizationId), "infinite"] as const,
  infiniteList: (organizationId: string, search: string) =>
    [...customersKeys.infiniteLists(organizationId), search] as const,
  details: (organizationId: string) =>
    [...customersKeys.organization(organizationId), "detail"] as const,
  detail: (organizationId: string, id: string) =>
    [...customersKeys.details(organizationId), id] as const,
  performances: (organizationId: string, id: string) =>
    [...customersKeys.detail(organizationId, id), "performance"] as const,
  performance: (
    organizationId: string,
    id: string,
    range: AnalyticsDateRange | null
  ) =>
    [
      ...customersKeys.performances(organizationId, id),
      range ?? "all-time",
    ] as const,
  writes: (organizationId: string) =>
    [...customersKeys.organization(organizationId), "write"] as const,
  locations: (organizationId: string, customerId: string) =>
    [...customersKeys.detail(organizationId, customerId), "locations"] as const,
  locationList: (
    organizationId: string,
    customerId: string,
    includeArchived: boolean
  ) =>
    [
      ...customersKeys.locations(organizationId, customerId),
      includeArchived,
    ] as const,
  locationWrites: (organizationId: string, customerId: string) =>
    [...customersKeys.locations(organizationId, customerId), "write"] as const,
  contacts: (organizationId: string, customerId: string) =>
    [...customersKeys.detail(organizationId, customerId), "contacts"] as const,
  contactList: (
    organizationId: string,
    customerId: string,
    includeArchived: boolean
  ) =>
    [
      ...customersKeys.contacts(organizationId, customerId),
      includeArchived,
    ] as const,
  contactWrites: (organizationId: string, customerId: string) =>
    [...customersKeys.contacts(organizationId, customerId), "write"] as const,
};

export const customersQueries = {
  list: (
    organizationId: string,
    params: NonNullable<CustomersControllerListData["query"]>
  ) =>
    queryOptions({
      queryKey: customersKeys.list(organizationId, params),
      staleTime: 60_000,
      queryFn: async ({ signal }) => {
        const { data } = await Customers.list({
          query: params,
          signal,
          throwOnError: true,
        });

        return data;
      },
    }),
  /**
   * How many customers each tab holds under the current search. Each total
   * comes from the list itself, asked for one row, so a tab's number always
   * matches the rows it opens.
   */
  viewCounts: (organizationId: string, search: string) =>
    queryOptions({
      queryKey: customersKeys.viewCounts(organizationId, search),
      staleTime: 60_000,
      queryFn: async ({ signal }) => {
        const count = async (view: CustomerView) => {
          const { data } = await Customers.list({
            query: toCustomerListQuery({
              ...customerViewSearch[view],
              page: 1,
              pageSize: 1,
              search,
              sort: "asc",
              sortBy: "name",
            }),
            signal,
            throwOnError: true,
          });

          return data.meta.total;
        };

        const [active, noTeam, archived] = await Promise.all([
          count("active"),
          count("noTeam"),
          count("archived"),
        ]);

        return { active, archived, noTeam };
      },
    }),
  infiniteList: (organizationId: string, search: string) =>
    infiniteQueryOptions({
      queryKey: customersKeys.infiniteList(organizationId, search),
      staleTime: 60_000,
      initialPageParam: 1,
      queryFn: async ({ pageParam, signal }) => {
        const { data } = await Customers.list({
          query: { search, page: pageParam, pageSize: 20, status: "active" },
          signal,
          throwOnError: true,
        });

        return data;
      },
      getNextPageParam: (lastPage) =>
        lastPage.meta.page < lastPage.meta.pageCount
          ? lastPage.meta.page + 1
          : undefined,
    }),
  detail: (organizationId: string, id: string, enabled = true) =>
    queryOptions({
      queryKey: customersKeys.detail(organizationId, id),
      staleTime: 60_000,
      enabled: enabled && Boolean(id),
      queryFn: async ({ signal }) => {
        const { data } = await Customers.get({
          path: { id },
          signal,
          throwOnError: true,
        });

        return data;
      },
    }),
  /**
   * The customer's loads, on-time, dwell and detention charged: all-time, or
   * for the loads created in `range` on the organization's calendar.
   */
  performance: (
    organizationId: string,
    id: string,
    range: AnalyticsDateRange | null
  ) =>
    queryOptions({
      queryKey: customersKeys.performance(organizationId, id, range),
      staleTime: 60_000,
      // Switching periods keeps the last figures on screen, dimmed.
      placeholderData: keepPreviousData,
      queryFn: async ({ signal }) => {
        const { data } = await Customers.getPerformance({
          path: { id },
          query: range ?? undefined,
          signal,
          throwOnError: true,
        });

        return data;
      },
    }),
  /** The customer's facilities that stops are planned from. */
  locations: (
    organizationId: string,
    customerId: string,
    includeArchived = false
  ) =>
    queryOptions({
      queryKey: customersKeys.locationList(
        organizationId,
        customerId,
        includeArchived
      ),
      staleTime: 60_000,
      // Stop forms render before a customer is chosen and pass "".
      enabled: Boolean(customerId),
      queryFn: async ({ signal }) => {
        const { data } = await CustomerLocations.list({
          path: { customerId },
          query: { includeArchived: String(includeArchived) },
          signal,
          throwOnError: true,
        });

        return data.data;
      },
    }),
  /** The people at the customer: shipping, receiving, billing. */
  contacts: (
    organizationId: string,
    customerId: string,
    includeArchived = false
  ) =>
    queryOptions({
      queryKey: customersKeys.contactList(
        organizationId,
        customerId,
        includeArchived
      ),
      staleTime: 60_000,
      enabled: Boolean(customerId),
      queryFn: async ({ signal }) => {
        const { data } = await CustomerContacts.list({
          path: { customerId },
          query: { includeArchived: String(includeArchived) },
          signal,
          throwOnError: true,
        });

        return data.data;
      },
    }),
};
