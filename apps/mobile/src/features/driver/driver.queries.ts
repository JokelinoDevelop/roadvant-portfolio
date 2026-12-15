import {
  ApiError,
  DriverDeliveries,
  DriverDocuments,
  DriverMessages,
  DriverRequests,
  DriverStats,
} from "@roadvant/api-client";
import type { DriverRequestsControllerListData } from "@roadvant/api-client";
import { infiniteQueryOptions, queryOptions } from "@tanstack/react-query";

import { driverKeys } from "./driver.keys";
import type {
  DriverDetailSource,
  DriverListPosition,
  DriverListView,
} from "./driver.keys";

const driverReadOptions = {
  staleTime: 30_000,
  retry: (failureCount: number, error: Error) =>
    !(
      error instanceof ApiError &&
      [400, 401, 403, 404, 422].includes(error.status)
    ) && failureCount < 2,
};

/** While the chat screen is open, new messages arrive within about five seconds. */
const DRIVER_MESSAGES_REFRESH_MS = 5000;

/**
 * Polling refetches every loaded page, so once older history is loaded the
 * chat refreshes less often rather than multiplying requests.
 */
const DRIVER_MESSAGES_WITH_HISTORY_REFRESH_MS = 30_000;

/** Unread badges follow the lists' pace rather than the open chat's. */
const DRIVER_UNREAD_REFRESH_MS = 30_000;

const DRIVER_MESSAGES_PAGE_SIZE = 50;

/** The newest page has no cursor; older pages carry the previous `nextCursor`. */
const NEWEST_MESSAGES_PAGE = "";

/** Context for the delivery map; refreshed while the driver looks at it. */
const DRIVER_PATH_REFRESH_MS = 60_000;

export const driverQueries = {
  /** `position` is required by, and only sent with, the `near_me` view. */
  list: (
    userId: string,
    listView: DriverListView,
    pageSize = 20,
    position: DriverListPosition | null = null
  ) =>
    infiniteQueryOptions({
      ...driverReadOptions,
      queryKey: driverKeys.infiniteList(userId, listView, pageSize, position),
      initialPageParam: 1,
      queryFn: async ({ signal, pageParam: page }) => {
        const options = { signal, throwOnError: true as const };

        if (listView === "active" || listView === "history") {
          const { data } = await DriverDeliveries.list({
            ...options,
            query: { view: listView, page, pageSize },
          });

          return data;
        }

        const query: NonNullable<DriverRequestsControllerListData["query"]> = {
          view: listView,
          page,
          pageSize,
        };

        if (listView === "near_me" && position) {
          query.latitude = position.latitude;
          query.longitude = position.longitude;
        }

        const { data } = await DriverRequests.list({ ...options, query });

        return data;
      },
      getNextPageParam: (lastPage) =>
        lastPage.meta.page < lastPage.meta.pageCount
          ? lastPage.meta.page + 1
          : undefined,
    }),
  detail: (
    userId: string,
    detailSource: DriverDetailSource,
    requestId: string
  ) =>
    queryOptions({
      ...driverReadOptions,
      queryKey: driverKeys.detail(userId, detailSource, requestId),
      queryFn: async ({ signal }) => {
        const options = {
          path: { requestId },
          signal,
          throwOnError: true as const,
        };

        const { data } =
          detailSource === "requests"
            ? await DriverRequests.get(options)
            : await DriverDeliveries.get(options);

        return data;
      },
    }),
  path: (userId: string, requestId: string) =>
    queryOptions({
      queryKey: driverKeys.path(userId, requestId),
      staleTime: DRIVER_PATH_REFRESH_MS,
      refetchInterval: DRIVER_PATH_REFRESH_MS,
      retry: (failureCount: number, error: Error) =>
        !(
          error instanceof ApiError &&
          [400, 401, 403, 404, 422].includes(error.status)
        ) && failureCount < 2,
      queryFn: async ({ signal }) => {
        const { data } = await DriverDeliveries.path({
          path: { requestId },
          signal,
          throwOnError: true,
        });

        return data;
      },
    }),
  /** Documents the broker shared on this delivery, newest first. */
  documents: (userId: string, requestId: string) =>
    queryOptions({
      ...driverReadOptions,
      queryKey: driverKeys.documents(userId, requestId),
      queryFn: async ({ signal }) => {
        const { data } = await DriverDocuments.list({
          path: { requestId },
          signal,
          throwOnError: true,
        });

        return data.data;
      },
    }),
  /**
   * The delivery's chat, newest page first. Polls while a screen observes it,
   * and refetches when the app returns to the foreground.
   */
  messages: (userId: string, requestId: string) =>
    infiniteQueryOptions({
      ...driverReadOptions,
      queryKey: driverKeys.messages(userId, requestId),
      staleTime: DRIVER_MESSAGES_REFRESH_MS,
      // Typed structurally: inferring from the query itself is circular here.
      refetchInterval: ({
        state,
      }: {
        state: { data?: { pages: unknown[] } };
      }) =>
        (state.data?.pages.length ?? 1) > 1
          ? DRIVER_MESSAGES_WITH_HISTORY_REFRESH_MS
          : DRIVER_MESSAGES_REFRESH_MS,
      initialPageParam: NEWEST_MESSAGES_PAGE,
      queryFn: async ({ signal, pageParam }) => {
        const { data } = await DriverMessages.list({
          path: { requestId },
          query: {
            cursor: pageParam === NEWEST_MESSAGES_PAGE ? undefined : pageParam,
            limit: DRIVER_MESSAGES_PAGE_SIZE,
          },
          signal,
          throwOnError: true,
        });

        return data;
      },
      getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    }),
  /** Unread broker messages per assignment, keyed by request id. */
  unreadMessages: (userId: string) =>
    queryOptions({
      ...driverReadOptions,
      queryKey: driverKeys.unreadMessages(userId),
      staleTime: DRIVER_UNREAD_REFRESH_MS,
      refetchInterval: DRIVER_UNREAD_REFRESH_MS,
      queryFn: async ({ signal }) => {
        const { data } = await DriverMessages.unread({
          signal,
          throwOnError: true,
        });

        return new Map(
          data.data.map(({ requestId, unreadCount }) => [
            requestId,
            unreadCount,
          ])
        );
      },
    }),
  /** The driver's month to date: deliveries, miles and on-time rate. */
  stats: (userId: string) =>
    queryOptions({
      ...driverReadOptions,
      queryKey: driverKeys.stats(userId),
      queryFn: async ({ signal }) => {
        const { data } = await DriverStats.get({ signal, throwOnError: true });

        return data;
      },
    }),
};
