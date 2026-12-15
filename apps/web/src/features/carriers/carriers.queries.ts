import { CarrierDrivers, Carriers } from "@roadvant/api-client";
import type { CarriersControllerListData } from "@roadvant/api-client";
import {
  infiniteQueryOptions,
  keepPreviousData,
  queryOptions,
} from "@tanstack/react-query";

import type { CarrierListSearch } from "./shared/carrier-list-search";

const STALE_MS = 60_000;

export const carriersKeys = {
  all: ["carriers"] as const,
  organization: (organizationId: string) =>
    [...carriersKeys.all, organizationId] as const,
  lists: (organizationId: string) =>
    [...carriersKeys.organization(organizationId), "list"] as const,
  list: (organizationId: string, params: CarrierListSearch) =>
    [...carriersKeys.lists(organizationId), params] as const,
  viewCounts: (organizationId: string, search: string) =>
    [...carriersKeys.lists(organizationId), "view-counts", search] as const,
  infiniteLists: (organizationId: string) =>
    [...carriersKeys.lists(organizationId), "infinite"] as const,
  infiniteList: (organizationId: string, search: string) =>
    [...carriersKeys.infiniteLists(organizationId), search] as const,
  details: (organizationId: string) =>
    [...carriersKeys.organization(organizationId), "detail"] as const,
  detail: (organizationId: string, id: string) =>
    [...carriersKeys.details(organizationId), id] as const,
  performance: (organizationId: string, id: string) =>
    [...carriersKeys.detail(organizationId, id), "performance"] as const,
  drivers: (organizationId: string, carrierId: string) =>
    [...carriersKeys.detail(organizationId, carrierId), "drivers"] as const,
  driverList: (
    organizationId: string,
    carrierId: string,
    includeArchived: boolean
  ) =>
    [
      ...carriersKeys.drivers(organizationId, carrierId),
      includeArchived,
    ] as const,
  writes: (organizationId: string) =>
    [...carriersKeys.organization(organizationId), "write"] as const,
  driverWrites: (organizationId: string, carrierId: string) =>
    [...carriersKeys.drivers(organizationId, carrierId), "write"] as const,
};

/** The directory's URL state as the API's query. */
function listQuery(
  params: CarrierListSearch
): NonNullable<CarriersControllerListData["query"]> {
  const query: NonNullable<CarriersControllerListData["query"]> = {
    page: params.page,
    pageSize: params.pageSize,
    archived: String(params.archived),
    sort: params.sort,
    sortBy: params.sortBy,
  };

  if (params.search) {
    query.search = params.search;
  }

  // "all" is the API's default: both statuses.
  if (params.status !== "all") {
    query.status = params.status;
  }

  return query;
}

export const carriersQueries = {
  list: (organizationId: string, params: CarrierListSearch) =>
    queryOptions({
      queryKey: carriersKeys.list(organizationId, params),
      staleTime: STALE_MS,
      queryFn: async ({ signal }) => {
        const { data } = await Carriers.list({
          query: listQuery(params),
          signal,
          throwOnError: true,
        });

        return data;
      },
    }),

  /**
   * How many carriers each tab holds under the current search. Each total
   * comes from the list itself, asked for one row, so a tab's number always
   * matches the rows it opens.
   */
  viewCounts: (organizationId: string, search: string) =>
    queryOptions({
      queryKey: carriersKeys.viewCounts(organizationId, search),
      staleTime: STALE_MS,
      queryFn: async ({ signal }) => {
        const count = async (
          view: Pick<CarrierListSearch, "archived" | "status">
        ) => {
          const { data } = await Carriers.list({
            query: listQuery({
              ...view,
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

        const [all, active, blocked, archived] = await Promise.all([
          count({ archived: false, status: "all" }),
          count({ archived: false, status: "active" }),
          count({ archived: false, status: "blocked" }),
          count({ archived: true, status: "all" }),
        ]);

        return { active, all, archived, blocked };
      },
    }),

  /** Carriers a load can be given: active and not archived. */
  infiniteAssignable: (organizationId: string, search: string) =>
    infiniteQueryOptions({
      queryKey: carriersKeys.infiniteList(organizationId, search),
      staleTime: STALE_MS,
      // The last results stay while a new search loads, so the picker keeps
      // its list (and its keyboard highlight) instead of emptying.
      placeholderData: keepPreviousData,
      initialPageParam: 1,
      queryFn: async ({ pageParam, signal }) => {
        const { data } = await Carriers.list({
          query: {
            search: search || undefined,
            page: pageParam,
            pageSize: 20,
            status: "active",
            archived: "false",
          },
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
      queryKey: carriersKeys.detail(organizationId, id),
      staleTime: STALE_MS,
      enabled: enabled && Boolean(id),
      queryFn: async ({ signal }) => {
        const { data } = await Carriers.get({
          path: { id },
          signal,
          throwOnError: true,
        });

        return data;
      },
    }),

  performance: (organizationId: string, id: string) =>
    queryOptions({
      queryKey: carriersKeys.performance(organizationId, id),
      staleTime: STALE_MS,
      queryFn: async ({ signal }) => {
        const { data } = await Carriers.getPerformance({
          path: { id },
          signal,
          throwOnError: true,
        });

        return data;
      },
    }),

  drivers: (
    organizationId: string,
    carrierId: string,
    includeArchived = false
  ) =>
    queryOptions({
      queryKey: carriersKeys.driverList(
        organizationId,
        carrierId,
        includeArchived
      ),
      staleTime: STALE_MS,
      // Callers without a carrier (a load moved by the organization's own drivers) pass "".
      enabled: Boolean(carrierId),
      queryFn: async ({ signal }) => {
        const { data } = await CarrierDrivers.list({
          path: { carrierId },
          query: { includeArchived: String(includeArchived) },
          signal,
          throwOnError: true,
        });

        return data.data;
      },
    }),
};
