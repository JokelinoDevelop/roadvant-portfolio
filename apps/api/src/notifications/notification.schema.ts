import type {
  BrokerNotificationKind,
  NotificationContent,
} from "@roadvant/shared/notifications";

/**
 * One notification occurrence. `dedupeKey` identifies the occurrence per
 * recipient: writing the same key twice stores one row, so retries, repeated
 * scans and concurrent API instances never notify twice.
 */
export type NotificationEvent = NotificationContent & {
  deliveryId: string;
  dedupeKey: string;
};

/** A notification for an organization's members, as opposed to a driver. */
export type BrokerNotificationEvent = Extract<
  NotificationEvent,
  { kind: BrokerNotificationKind }
>;
