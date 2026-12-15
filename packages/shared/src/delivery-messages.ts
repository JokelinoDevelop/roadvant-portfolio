/**
 * Delivery chat vocabulary and limits. The API enforces them; web and mobile
 * check drafts against the same limit before sending.
 */

/** Who sent a chat message: an organization user (broker) or the driver. */
export const DELIVERY_MESSAGE_SENDER_ROLES = ["broker", "driver"] as const;

export type DeliveryMessageSenderRole =
  (typeof DELIVERY_MESSAGE_SENDER_ROLES)[number];

/** Characters in one message body, after trimming. */
export const MAX_DELIVERY_MESSAGE_LENGTH = 2000;
