import type {
  NotificationsResponseDtoOutput,
  UnreadNotificationsByDeliveryDtoOutput,
} from "@roadvant/api-client";

export type NotificationsPage = NotificationsResponseDtoOutput;

export type Notification = NotificationsPage["data"][number];

/** A delivery's unread notifications: how many, and the one that speaks for them. */
export type UnreadLoad = UnreadNotificationsByDeliveryDtoOutput["data"][number];
