import { RosterDrivers } from "@roadvant/api-client";
import type { RosterDriversControllerListData } from "@roadvant/api-client";
import { infiniteQueryOptions, queryOptions } from "@tanstack/react-query";

import type { RosterDriverListSearch } from "./shared/roster-driver-list-search";

const STALE_MS = 60_000;

/** Availability follows loads and tracking, so lists refresh while open. */
const AVAILABILITY_REFRESH_MS = 60_000;

export const rosterDriversKeys = {
  all: ["roster-drivers"] as const,
  organization: (organizationId: string) =>
    [...rosterDriversKeys.all, organizationId] as const,
  lists: (organizationId: string) =>
    [...rosterDriversKeys.organization(organizationId), "list"] as const,
  list: (organizationId: string, params: RosterDriverListSearch) =>
    [...rosterDriversKeys.lists(organizationId), params] as const,
  viewCounts: (organizationId: string, search: string) =>
    [
      ...rosterDriversKeys.lists(organizationId),
      "view-counts",
      search,
    ] as const,
  infiniteList: (organizationId: string, search: string) =>
    [...rosterDriversKeys.lists(organizationId), "infinite", search] as const,
  positions: (organizationId: string) =>
    [...rosterDriversKeys.lists(organizationId), "positions"] as const,
  details: (organizationId: string) =>
    [...rosterDriversKeys.organization(organizationId), "detail"] as const,
  detail: (organizationId: string, id: string) =>
    [...rosterDriversKeys.details(organizationId), id] as const,
  performance: (organizationId: string, id: string) =>
    [...rosterDriversKeys.detail(organizationId, id), "performance"] as const,
  writes: (organizationId: string) =>
    [...rosterDriversKeys.organization(organizationId), "write"] as const,
};

const PICKABLE_PARAMS: RosterDriverListSearch = {
  page: 1,
  pageSize: 100,
  search: "",
  availability: "all",
  archived: false,
  sort: "asc",
  sortBy: "name",
  layout: "list",
};

/** The roster's URL state as the API's query. */
function listQuery(
  params: RosterDriverListSearch
): NonNullable<RosterDriversControllerListData["query"]> {
  const query: NonNullable<RosterDriversControllerListData["query"]> = {
    page: params.page,
    pageSize: params.pageSize,
    archived: String(params.archived),
    sort: params.sort,
    sortBy: params.sortBy,
  };

  if (params.search) {
    query.search = params.search;
  }

  // "all" is the API's default: every availability.
  if (params.availability !== "all") {
    query.availability = params.availability;
  }

  return query;
}

export const rosterDriversQueries = {
  list: (organizationId: string, params: RosterDriverListSearch) =>
    queryOptions({
      queryKey: rosterDriversKeys.list(organizationId, params),
      staleTime: STALE_MS,
      refetchInterval: AVAILABILITY_REFRESH_MS,
      queryFn: async ({ signal }) => {
        const { data } = await RosterDrivers.list({
          query: listQuery(params),
          signal,
          throwOnError: true,
        });

        return data;
      },
    }),

  /**
   * How many drivers each tab holds under the current search. Each total
   * comes from the list itself, asked for one row, so a tab's number always
   * matches the rows it opens.
   */
  viewCounts: (organizationId: string, search: string) =>
    queryOptions({
      queryKey: rosterDriversKeys.viewCounts(organizationId, search),
      staleTime: STALE_MS,
      refetchInterval: AVAILABILITY_REFRESH_MS,
      queryFn: async ({ signal }) => {
        const count = async (
          view: Pick<RosterDriverListSearch, "archived" | "availability">
        ) => {
          const { data } = await RosterDrivers.list({
            query: listQuery({
              ...view,
              page: 1,
              pageSize: 1,
              search,
              sort: "asc",
              sortBy: "name",
              layout: "list",
            }),
            signal,
            throwOnError: true,
          });

          return data.meta.total;
        };

        const [all, onLoad, free, pendingRequest, archived] = await Promise.all(
          [
            count({ archived: false, availability: "all" }),
            count({ archived: false, availability: "on_load" }),
            count({ archived: false, availability: "free" }),
            count({ archived: false, availability: "pending_request" }),
            count({ archived: true, availability: "all" }),
          ]
        );

        return {
          all,
          archived,
          free,
          on_load: onLoad,
          pending_request: pendingRequest,
        };
      },
    }),

  /** Where every current driver is, for the roster's map. */
  positions: (organizationId: string) =>
    queryOptions({
      queryKey: rosterDriversKeys.positions(organizationId),
      staleTime: STALE_MS,
      refetchInterval: AVAILABILITY_REFRESH_MS,
      queryFn: async ({ signal }) => {
        const { data } = await RosterDrivers.listPositions({
          signal,
          throwOnError: true,
        });

        return data.data;
      },
    }),

  /** Drivers a load can be given: not archived, with their availability. */
  infiniteAssignable: (organizationId: string, search: string) =>
    infiniteQueryOptions({
      queryKey: rosterDriversKeys.infiniteList(organizationId, search),
      staleTime: STALE_MS,
      initialPageParam: 1,
      queryFn: async ({ pageParam, signal }) => {
        const { data } = await RosterDrivers.list({
          query: {
            search: search || undefined,
            page: pageParam,
            pageSize: 20,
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

  /**
   * Every current driver with availability, for the request dialog's picker.
   * Small fleets fit one page; callers on a carrier's load pass `enabled` false.
   */
  pickable: (organizationId: string, enabled: boolean) =>
    queryOptions({
      ...rosterDriversQueries.list(organizationId, PICKABLE_PARAMS),
      enabled,
    }),

  detail: (organizationId: string, id: string, enabled = true) =>
    queryOptions({
      queryKey: rosterDriversKeys.detail(organizationId, id),
      staleTime: STALE_MS,
      refetchInterval: AVAILABILITY_REFRESH_MS,
      enabled: enabled && Boolean(id),
      queryFn: async ({ signal }) => {
        const { data } = await RosterDrivers.get({
          path: { id },
          signal,
          throwOnError: true,
        });

        return data;
      },
    }),

  performance: (organizationId: string, id: string) =>
    queryOptions({
      queryKey: rosterDriversKeys.performance(organizationId, id),
      staleTime: STALE_MS,
      queryFn: async ({ signal }) => {
        const { data } = await RosterDrivers.getPerformance({
          path: { id },
          signal,
          throwOnError: true,
        });

        return data;
      },
    }),
};
