import type { DriverRequestsControllerListData } from "@roadvant/api-client";

export type DriverListView = NonNullable<
  NonNullable<DriverRequestsControllerListData["query"]>["view"]
>;

export type DriverDetailSource = "requests" | "deliveries";

/** The driver's rounded position; part of the `near_me` list's identity. */
export type DriverListPosition = { latitude: number; longitude: number };

/** Views of open requests awaiting the driver's decision, rather than deliveries. */
export function isRequestListView(listView: DriverListView) {
  return (
    listView === "requests" ||
    listView === "expiring_soon" ||
    listView === "near_me"
  );
}

export const driverKeys = {
  all: (userId: string) => ["driver", userId] as const,
  lists: (userId: string) => [...driverKeys.all(userId), "lists"] as const,
  list: (userId: string, listView: DriverListView) =>
    [...driverKeys.lists(userId), listView] as const,
  infiniteList: (
    userId: string,
    listView: DriverListView,
    pageSize: number,
    position: DriverListPosition | null = null
  ) =>
    [
      ...driverKeys.list(userId, listView),
      "infinite",
      { pageSize, position },
    ] as const,
  details: (userId: string) => [...driverKeys.all(userId), "details"] as const,
  detail: (
    userId: string,
    detailSource: DriverDetailSource,
    requestId: string
  ) => [...driverKeys.details(userId), detailSource, requestId] as const,
  path: (userId: string, requestId: string) =>
    [...driverKeys.all(userId), "path", requestId] as const,
  documents: (userId: string, requestId: string) =>
    [...driverKeys.all(userId), "documents", requestId] as const,
  stats: (userId: string) => [...driverKeys.all(userId), "stats"] as const,
  messages: (userId: string, requestId: string) =>
    [...driverKeys.all(userId), "messages", requestId] as const,
  unreadMessages: (userId: string) =>
    [...driverKeys.all(userId), "unread-messages"] as const,
  checkIn: (userId: string, requestId: string) =>
    [...driverKeys.all(userId), "check-in", requestId] as const,
};
