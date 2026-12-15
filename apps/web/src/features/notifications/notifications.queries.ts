import { Notifications } from "@roadvant/api-client";
import { infiniteQueryOptions, queryOptions } from "@tanstack/react-query";

/** New notifications show up within about a minute, like the board's badges. */
const UNREAD_REFRESH_MS = 60 * 1000;

const INBOX_PAGE_SIZE = 20;

/** A load's card of updates shows its newest few; the rest are its history. */
const DELIVERY_PAGE_SIZE = 20;

/** The newest page has no cursor; older pages carry the previous `nextCursor`. */
const NEWEST_PAGE = "";

export const notificationsKeys = {
  all: ["notifications"] as const,

  organization: (organizationId: string) =>
    [...notificationsKeys.all, organizationId] as const,

  inbox: (organizationId: string) =>
    [...notificationsKeys.organization(organizationId), "inbox"] as const,

  newestUnread: (organizationId: string) =>
    [
      ...notificationsKeys.organization(organizationId),
      "newest-unread",
    ] as const,

  unreadCount: (organizationId: string) =>
    [
      ...notificationsKeys.organization(organizationId),
      "unread-count",
    ] as const,

  unreadByDelivery: (organizationId: string) =>
    [
      ...notificationsKeys.organization(organizationId),
      "unread-by-delivery",
    ] as const,

  deliveries: (organizationId: string) =>
    [...notificationsKeys.organization(organizationId), "delivery"] as const,

  delivery: (organizationId: string, deliveryId: string) =>
    [...notificationsKeys.deliveries(organizationId), deliveryId] as const,
};

export const notificationsQueries = {
  /**
   * The signed-in user's inbox, newest first; older pages load on request.
   * Always stale, so opening the bell shows what the count already reports.
   */
  inbox: (organizationId: string) =>
    infiniteQueryOptions({
      queryFn: async ({ pageParam }) => {
        const { data } = await Notifications.list({
          query: {
            cursor: pageParam === NEWEST_PAGE ? undefined : pageParam,
            limit: INBOX_PAGE_SIZE,
          },
          throwOnError: true,
        });

        return data;
      },
      queryKey: notificationsKeys.inbox(organizationId),
      initialPageParam: NEWEST_PAGE,
      getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
      staleTime: 0,
    }),

  /** The newest unread notification, for the toast when the count rises. */
  newestUnread: (organizationId: string) =>
    queryOptions({
      queryFn: async () => {
        const { data } = await Notifications.list({
          query: { limit: 1, unread: "true" },
          throwOnError: true,
        });

        return data.data[0] ?? null;
      },
      queryKey: notificationsKeys.newestUnread(organizationId),
      staleTime: 0,
    }),

  /**
   * Polls every minute while the shell is open, and on every return to the
   * tab: the count is cheap, and a returning dispatcher should see it current.
   */
  unreadCount: (organizationId: string) =>
    queryOptions({
      queryFn: async () => {
        const { data } = await Notifications.unreadCount({
          throwOnError: true,
        });

        return data.count;
      },
      queryKey: notificationsKeys.unreadCount(organizationId),
      refetchInterval: UNREAD_REFRESH_MS,
      refetchOnWindowFocus: "always",
      staleTime: UNREAD_REFRESH_MS,
    }),

  /**
   * The deliveries with unread notifications, most pressing first: how many
   * each has and the one that speaks for them. The bell lists them, and each
   * load's row and page reads its own count from it. Polled with the count.
   */
  unreadByDelivery: (organizationId: string) =>
    queryOptions({
      queryFn: async () => {
        const { data } = await Notifications.unreadByDelivery({
          throwOnError: true,
        });

        return data.data;
      },
      queryKey: notificationsKeys.unreadByDelivery(organizationId),
      refetchInterval: UNREAD_REFRESH_MS,
      refetchOnWindowFocus: "always",
      staleTime: UNREAD_REFRESH_MS,
    }),

  /** One delivery's newest notifications, read and unread, newest first. */
  delivery: (organizationId: string, deliveryId: string) =>
    queryOptions({
      queryFn: async () => {
        const { data } = await Notifications.list({
          query: { deliveryId, limit: DELIVERY_PAGE_SIZE },
          throwOnError: true,
        });

        return data.data;
      },
      queryKey: notificationsKeys.delivery(organizationId, deliveryId),
      staleTime: 0,
    }),
};
