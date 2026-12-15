import { Deliveries, DeliveryActivity } from "@roadvant/api-client";
import type {
  DeliveriesControllerListData,
  DeliveriesControllerLivePositionsData,
} from "@roadvant/api-client";
import { queryOptions } from "@tanstack/react-query";

import type {
  DeliveryListParams,
  LivePositionsSearch,
} from "./shared/delivery-list-search";
import {
  defaultDeliverySort,
  deliverySortQuery,
} from "./shared/delivery-list-sort";
import { listViewQuery } from "./shared/delivery-list-views";

const STALE_MS = 60 * 1000;
const LIVE_DETAIL_REFRESH_MS = 60 * 1000;
const LIVE_POSITIONS_REFRESH_MS = 30 * 1000;

type DeliveryListKeyParams = {
  organizationId: string;
  query: DeliveryListParams;
};

export const deliveriesKeys = {
  all: ["deliveries"] as const,

  lists: () => [...deliveriesKeys.all, "list"] as const,

  organizationLists: (organizationId: string) =>
    [...deliveriesKeys.lists(), organizationId] as const,

  list: (params: DeliveryListKeyParams) =>
    [
      ...deliveriesKeys.organizationLists(params.organizationId),
      params.query,
    ] as const,

  livePositions: (organizationId: string, query: LivePositionsSearch) =>
    [...deliveriesKeys.all, "live-positions", organizationId, query] as const,

  details: () => [...deliveriesKeys.all, "detail"] as const,

  organizationDetails: (organizationId: string) =>
    [...deliveriesKeys.details(), organizationId] as const,

  detail: (organizationId: string, id: string) =>
    [...deliveriesKeys.organizationDetails(organizationId), id] as const,
  activities: () => [...deliveriesKeys.all, "activity"] as const,

  organizationActivities: (organizationId: string) =>
    [...deliveriesKeys.activities(), organizationId] as const,

  activityPages: (organizationId: string, id: string) =>
    [...deliveriesKeys.organizationActivities(organizationId), id] as const,

  activity: (organizationId: string, id: string, page: number) =>
    [...deliveriesKeys.activityPages(organizationId, id), page] as const,
};

export const deliveriesQueries = {
  activity: (organizationId: string, id: string, page: number) =>
    queryOptions({
      queryFn: async () => {
        const { data } = await DeliveryActivity.listActivity({
          path: { id },
          query: { page, pageSize: 30 },
          throwOnError: true,
        });

        return data;
      },
      queryKey: deliveriesKeys.activity(organizationId, id, page),
      staleTime: STALE_MS,
    }),
  detail: (organizationId: string, id: string) =>
    queryOptions({
      queryFn: async () => {
        const { data } = await Deliveries.get({
          path: { id },
          throwOnError: true,
        });

        return data;
      },
      queryKey: deliveriesKeys.detail(organizationId, id),
      // An active delivery's stop progress changes from the driver's phone;
      // keep it current while the tab is visible.
      refetchInterval: ({ state }) =>
        state.data?.status === "active" ? LIVE_DETAIL_REFRESH_MS : false,
      staleTime: STALE_MS,
    }),

  /**
   * Where each tracked delivery in the list's view was last seen, for the
   * map board. Refreshes every 30 s while the tab is visible.
   */
  livePositions: (organizationId: string, search: LivePositionsSearch) => {
    const params = {
      search: search.search,
      status: search.status,
      carrierId: search.carrierId,
      customerId: search.customerId,
      rosterDriverId: search.rosterDriverId,
      day: search.day,
      ownDriversOnly: search.ownDriversOnly,
    };

    return queryOptions({
      queryFn: async () => {
        // The board shows every match, in no order, so paging and sorting drop out.
        const { sortBy: _sortBy, ...filters } = listViewQuery(
          params.status,
          Date.now()
        );

        const query: NonNullable<
          DeliveriesControllerLivePositionsData["query"]
        > = { ...filters };

        if (params.search) {
          query.search = params.search;
        }

        if (params.carrierId) {
          query.carrierId = params.carrierId;
        }

        if (params.customerId) {
          query.customerId = params.customerId;
        }

        if (params.rosterDriverId) {
          query.rosterDriverId = params.rosterDriverId;
        }

        if (params.day) {
          query.nextStopDay = params.day;
        }

        if (params.ownDriversOnly) {
          query.ownDriversOnly = "true";
        }

        const { data } = await Deliveries.livePositions({
          query,
          throwOnError: true,
        });

        return data;
      },
      queryKey: deliveriesKeys.livePositions(organizationId, params),
      refetchInterval: LIVE_POSITIONS_REFRESH_MS,
      staleTime: LIVE_POSITIONS_REFRESH_MS / 2,
    });
  },

  /**
   * One list page. Only the list params key the query, so URL state such as
   * the previewed delivery never refetches the list.
   */
  list: (organizationId: string, search: DeliveryListParams) => {
    const params: DeliveryListParams = {
      page: search.page,
      pageSize: search.pageSize,
      search: search.search,
      status: search.status,
      sort: search.sort,
      carrierId: search.carrierId,
      customerId: search.customerId,
      rosterDriverId: search.rosterDriverId,
      day: search.day,
    };

    return queryOptions({
      queryFn: async () => {
        const query: NonNullable<DeliveriesControllerListData["query"]> = {
          page: params.page,
          pageSize: params.pageSize,
          ...listViewQuery(params.status, Date.now()),
          ...deliverySortQuery(
            params.sort ?? defaultDeliverySort(params.status, params.day)
          ),
        };

        if (params.search) {
          query.search = params.search;
        }

        if (params.carrierId) {
          query.carrierId = params.carrierId;
        }

        if (params.customerId) {
          query.customerId = params.customerId;
        }

        if (params.rosterDriverId) {
          query.rosterDriverId = params.rosterDriverId;
        }

        if (params.day) {
          query.nextStopDay = params.day;
        }

        const { data } = await Deliveries.list({
          query,
          throwOnError: true,
        });

        return data;
      },
      queryKey: deliveriesKeys.list({ organizationId, query: params }),
      staleTime: STALE_MS,
    });
  },
};
