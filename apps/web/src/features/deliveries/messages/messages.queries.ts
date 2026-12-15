import { BrokerMessages } from "@roadvant/api-client";
import { infiniteQueryOptions, queryOptions } from "@tanstack/react-query";

import { deliveriesKeys } from "../deliveries.queries";

/** While the chat is open, new messages arrive within about five seconds. */
const THREAD_REFRESH_MS = 5 * 1000;

/**
 * Polling refetches every loaded page, so once older history is open the
 * thread refreshes less often rather than multiplying requests.
 */
const THREAD_WITH_HISTORY_REFRESH_MS = 30 * 1000;

/** Unread badges follow the list's pace rather than the open chat's. */
const UNREAD_REFRESH_MS = 30 * 1000;

const THREAD_PAGE_SIZE = 50;

/** The newest page has no cursor; older pages carry the previous `nextCursor`. */
const NEWEST_PAGE = "";

export const messagesKeys = {
  all: [...deliveriesKeys.all, "messages"] as const,

  organization: (organizationId: string) =>
    [...messagesKeys.all, organizationId] as const,

  thread: (organizationId: string, deliveryId: string) =>
    [
      ...messagesKeys.organization(organizationId),
      "thread",
      deliveryId,
    ] as const,

  unread: (organizationId: string) =>
    [...messagesKeys.organization(organizationId), "unread"] as const,
};

export const messagesQueries = {
  /**
   * The delivery's chat, newest page first; older pages load on request.
   * Polls only while a component holds it, which is while the chat is open.
   */
  thread: (organizationId: string, deliveryId: string) =>
    infiniteQueryOptions({
      queryFn: async ({ pageParam }) => {
        const { data } = await BrokerMessages.list({
          path: { deliveryId },
          query: {
            cursor: pageParam === NEWEST_PAGE ? undefined : pageParam,
            limit: THREAD_PAGE_SIZE,
          },
          throwOnError: true,
        });

        return data;
      },
      queryKey: messagesKeys.thread(organizationId, deliveryId),
      initialPageParam: NEWEST_PAGE,
      getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
      refetchInterval: ({ state }) =>
        (state.data?.pages.length ?? 1) > 1
          ? THREAD_WITH_HISTORY_REFRESH_MS
          : THREAD_REFRESH_MS,
      staleTime: THREAD_REFRESH_MS,
    }),

  /** Unread driver messages per open delivery, for the signed-in user. */
  unread: (organizationId: string) =>
    queryOptions({
      queryFn: async () => {
        const { data } = await BrokerMessages.unread({ throwOnError: true });

        return new Map(
          data.data.map(({ deliveryId, unreadCount }) => [
            deliveryId,
            unreadCount,
          ])
        );
      },
      queryKey: messagesKeys.unread(organizationId),
      refetchInterval: UNREAD_REFRESH_MS,
      staleTime: UNREAD_REFRESH_MS,
    }),
};
