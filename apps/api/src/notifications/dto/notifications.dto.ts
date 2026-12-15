import { CHECK_IN_ANSWERS } from "@roadvant/shared/check-ins";
import { createZodDto } from "nestjs-zod";
import { z } from "zod";

import { isoDateTimeSchema } from "@/common/schemas/date.schema";

export const NOTIFICATIONS_PAGE_MAX = 50;

const NOTIFICATIONS_PAGE_DEFAULT = 20;

/**
 * Keyset position: the oldest returned notification. The database compares
 * its stored `(created_at, id)`, so the cursor never carries a rounded time.
 */
const notificationsCursorSchema = z.object({ id: z.uuid() });

export type NotificationsCursor = z.infer<typeof notificationsCursorSchema>;

export function encodeNotificationsCursor(cursor: NotificationsCursor) {
  return Buffer.from(JSON.stringify(cursor)).toString("base64url");
}

function decodeNotificationsCursor(value: string, ctx: z.RefinementCtx) {
  try {
    const decoded: unknown = JSON.parse(
      Buffer.from(value, "base64url").toString("utf-8")
    );

    const cursor = notificationsCursorSchema.safeParse(decoded);

    if (cursor.success) {
      return cursor.data;
    }
  } catch {
    // Malformed base64/JSON is reported as the same validation issue below.
  }

  ctx.addIssue({ code: "custom", message: "Invalid cursor" });

  return z.NEVER;
}

export const notificationsQuerySchema = z.object({
  cursor: z
    .string()
    .max(512)
    .transform(decodeNotificationsCursor)
    .optional()
    .describe("Opaque nextCursor from the previous page, for older items"),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(NOTIFICATIONS_PAGE_MAX)
    .default(NOTIFICATIONS_PAGE_DEFAULT),
  unread: z.stringbool().default(false).describe("Only unread notifications"),
  deliveryId: z
    .uuid()
    .optional()
    .describe("Only this delivery's notifications"),
});

export class NotificationsQueryDto extends createZodDto(
  notificationsQuerySchema
) {}

export type NotificationsQuery = z.infer<typeof notificationsQuerySchema>;

const driverRequestPayloadSchema = z.object({
  loadNumber: z.string(),
  driverEmail: z.string(),
  /** The driver's name on the roster, when the organization has one for the email. */
  driverName: z.string().optional(),
});

const stopPayloadSchema = z.object({
  loadNumber: z.string(),
  stopId: z.uuid(),
  stopLabel: z.string(),
});

const runningLatePayloadSchema = stopPayloadSchema.extend({
  /** Present when the truck has been off its route for 10 minutes or more. */
  offRouteMinutes: z.number().int().optional(),
  /** Present when the truck has been stopped away from every stop for 20 minutes or more. */
  stoppedMinutes: z.number().int().optional(),
});

const zonePayloadSchema = z.object({
  loadNumber: z.string(),
  zoneId: z.uuid(),
  zoneName: z.string(),
});

const deliveryPayloadSchema = z.object({ loadNumber: z.string() });

const checkInAnsweredPayloadSchema = z.object({
  loadNumber: z.string(),
  answer: z.enum(CHECK_IN_ANSWERS),
  /** Present when the driver said how late they will be. */
  delayMinutes: z.number().int().optional(),
});

const driverAssignmentPayloadSchema = z.object({
  loadNumber: z.string(),
  requestId: z.uuid(),
});

const driverLoadReceivedPayloadSchema = driverAssignmentPayloadSchema.extend({
  /** The driver was assigned the load; there is nothing to accept. */
  assigned: z.boolean().optional(),
});

function notificationItem<
  const Kind extends string,
  Payload extends z.ZodObject,
>(kind: Kind, payload: Payload) {
  return z.object({
    id: z.uuid(),
    kind: z.literal(kind),
    deliveryId: z.uuid().nullable(),
    payload,
    createdAt: isoDateTimeSchema,
    readAt: isoDateTimeSchema.nullable(),
  });
}

export const notificationSchema = z.discriminatedUnion("kind", [
  notificationItem("request_accepted", driverRequestPayloadSchema),
  notificationItem("request_declined", driverRequestPayloadSchema),
  notificationItem("request_expired", driverRequestPayloadSchema),
  notificationItem("stop_arrived", stopPayloadSchema),
  notificationItem("approaching_stop", stopPayloadSchema),
  notificationItem("arrival_far_from_stop", stopPayloadSchema),
  notificationItem("zone_entered", zonePayloadSchema),
  notificationItem("zone_exited", zonePayloadSchema),
  notificationItem("delivery_completed", deliveryPayloadSchema),
  notificationItem("running_late", runningLatePayloadSchema),
  notificationItem("location_lost", deliveryPayloadSchema),
  notificationItem("proof_uploaded", stopPayloadSchema),
  notificationItem("check_in_answered", checkInAnsweredPayloadSchema),
  notificationItem("check_in_unanswered", deliveryPayloadSchema),
  notificationItem("driver_request_received", driverLoadReceivedPayloadSchema),
  notificationItem("driver_request_withdrawn", driverAssignmentPayloadSchema),
  notificationItem("driver_stops_changed", driverAssignmentPayloadSchema),
  notificationItem("driver_message_received", driverAssignmentPayloadSchema),
  notificationItem("driver_check_in_requested", driverAssignmentPayloadSchema),
]);

export const notificationsResponseSchema = z.object({
  /** Newest first. */
  data: z.array(notificationSchema),
  nextCursor: z.string().nullable(),
});

export class NotificationsResponseDto extends createZodDto(
  notificationsResponseSchema
) {}

export type NotificationsResponseInput = z.input<
  typeof notificationsResponseSchema
>;

export const unreadNotificationsCountSchema = z.object({
  count: z.number().int().min(0),
});

export class UnreadNotificationsCountDto extends createZodDto(
  unreadNotificationsCountSchema
) {}

export type UnreadNotificationsCountInput = z.input<
  typeof unreadNotificationsCountSchema
>;

export const unreadNotificationsByDeliverySchema = z.object({
  /** Every delivery the reader has unread notifications about, most pressing first. */
  data: z.array(
    z.object({
      deliveryId: z.uuid(),
      count: z.number().int().min(1),
      /** When the newest of them arrived. */
      latestAt: isoDateTimeSchema,
      /** The newest that waits on the office, or else the newest. */
      headline: notificationSchema,
    })
  ),
});

export class UnreadNotificationsByDeliveryDto extends createZodDto(
  unreadNotificationsByDeliverySchema
) {}

export type UnreadNotificationsByDeliveryInput = z.input<
  typeof unreadNotificationsByDeliverySchema
>;

export const markNotificationsReadQuerySchema = z.object({
  deliveryId: z
    .uuid()
    .optional()
    .describe("Only this delivery's notifications; all of them when absent"),
});

export class MarkNotificationsReadQueryDto extends createZodDto(
  markNotificationsReadQuerySchema
) {}
