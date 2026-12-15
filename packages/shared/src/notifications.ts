import { CHECK_IN_ANSWERS } from "@roadvant/shared/check-ins";
import { z } from "zod";

/**
 * Notification vocabulary. Broker kinds go to every member of the delivery's
 * organization; driver kinds go to the driver a request was sent to.
 */
export const BROKER_NOTIFICATION_KINDS = [
  "request_accepted",
  "request_declined",
  "request_expired",
  "stop_arrived",
  "delivery_completed",
  "running_late",
  "location_lost",
  "proof_uploaded",
  "approaching_stop",
  "arrival_far_from_stop",
  "zone_entered",
  "zone_exited",
  "check_in_answered",
  "check_in_unanswered",
] as const;

export const DRIVER_NOTIFICATION_KINDS = [
  "driver_request_received",
  "driver_request_withdrawn",
  "driver_stops_changed",
  "driver_message_received",
  "driver_check_in_requested",
] as const;

export const NOTIFICATION_KINDS = [
  ...BROKER_NOTIFICATION_KINDS,
  ...DRIVER_NOTIFICATION_KINDS,
] as const;

export type BrokerNotificationKind = (typeof BROKER_NOTIFICATION_KINDS)[number];

export type DriverNotificationKind = (typeof DRIVER_NOTIFICATION_KINDS)[number];

export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

/**
 * The broker kinds that wait on the office: a driver who said no or nothing,
 * a load running late, a truck gone quiet. They lead a load's updates and
 * are the only ones that interrupt.
 */
export const ACTION_NOTIFICATION_KINDS = [
  "request_declined",
  "request_expired",
  "running_late",
  "location_lost",
  "check_in_unanswered",
] as const satisfies readonly BrokerNotificationKind[];

const ACTION_KINDS = new Set<string>(ACTION_NOTIFICATION_KINDS);

export function notificationNeedsAction(kind: NotificationKind) {
  return ACTION_KINDS.has(kind);
}

const loadNumberSchema = z.string().min(1);

const driverRequestPayloadSchema = z.strictObject({
  loadNumber: loadNumberSchema,
  driverEmail: z.email(),
  /** The driver's name on the roster; absent for an email nobody there has. */
  driverName: z.string().min(1).optional(),
});

const stopPayloadSchema = z.strictObject({
  loadNumber: loadNumberSchema,
  stopId: z.uuid(),
  stopLabel: z.string().min(1),
});

/** Running late, with how long the truck has been off its route or stopped when it is. */
const runningLatePayloadSchema = stopPayloadSchema.extend({
  offRouteMinutes: z.number().int().positive().optional(),
  stoppedMinutes: z.number().int().positive().optional(),
});

const zonePayloadSchema = z.strictObject({
  loadNumber: loadNumberSchema,
  zoneId: z.uuid(),
  zoneName: z.string().min(1),
});

const deliveryPayloadSchema = z.strictObject({
  loadNumber: loadNumberSchema,
});

/** The driver's reply to a check-in; the note goes to the chat, not here. */
const checkInAnsweredPayloadSchema = z.strictObject({
  loadNumber: loadNumberSchema,
  answer: z.enum(CHECK_IN_ANSWERS),
  delayMinutes: z.number().int().positive().optional(),
});

/** Driver notifications link to the request the driver holds. */
const driverAssignmentPayloadSchema = z.strictObject({
  loadNumber: loadNumberSchema,
  requestId: z.uuid(),
});

/** A load offered to the driver, or one they were put on directly. */
const driverLoadReceivedPayloadSchema = driverAssignmentPayloadSchema.extend({
  /** The driver was assigned the load; there is nothing to accept. */
  assigned: z.boolean().optional(),
});

/**
 * What each notification kind stores: the few display values that must
 * survive later edits to the delivery. Every write is parsed against this, so
 * a stored payload always matches its kind.
 */
export const notificationContentSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("request_accepted"),
    payload: driverRequestPayloadSchema,
  }),
  z.strictObject({
    kind: z.literal("request_declined"),
    payload: driverRequestPayloadSchema,
  }),
  z.strictObject({
    kind: z.literal("request_expired"),
    payload: driverRequestPayloadSchema,
  }),
  z.strictObject({
    kind: z.literal("stop_arrived"),
    payload: stopPayloadSchema,
  }),
  z.strictObject({
    kind: z.literal("delivery_completed"),
    payload: deliveryPayloadSchema,
  }),
  z.strictObject({
    kind: z.literal("running_late"),
    payload: runningLatePayloadSchema,
  }),
  z.strictObject({
    kind: z.literal("location_lost"),
    payload: deliveryPayloadSchema,
  }),
  z.strictObject({
    kind: z.literal("proof_uploaded"),
    payload: stopPayloadSchema,
  }),
  z.strictObject({
    kind: z.literal("approaching_stop"),
    payload: stopPayloadSchema,
  }),
  z.strictObject({
    kind: z.literal("arrival_far_from_stop"),
    payload: stopPayloadSchema,
  }),
  z.strictObject({
    kind: z.literal("zone_entered"),
    payload: zonePayloadSchema,
  }),
  z.strictObject({
    kind: z.literal("zone_exited"),
    payload: zonePayloadSchema,
  }),
  z.strictObject({
    kind: z.literal("check_in_answered"),
    payload: checkInAnsweredPayloadSchema,
  }),
  z.strictObject({
    kind: z.literal("check_in_unanswered"),
    payload: deliveryPayloadSchema,
  }),
  z.strictObject({
    kind: z.literal("driver_request_received"),
    payload: driverLoadReceivedPayloadSchema,
  }),
  z.strictObject({
    kind: z.literal("driver_request_withdrawn"),
    payload: driverAssignmentPayloadSchema,
  }),
  z.strictObject({
    kind: z.literal("driver_stops_changed"),
    payload: driverAssignmentPayloadSchema,
  }),
  z.strictObject({
    kind: z.literal("driver_message_received"),
    payload: driverAssignmentPayloadSchema,
  }),
  z.strictObject({
    kind: z.literal("driver_check_in_requested"),
    payload: driverAssignmentPayloadSchema,
  }),
]);

export type NotificationContent = z.infer<typeof notificationContentSchema>;

export type NotificationPayload = NotificationContent["payload"];

/** ISO weekdays: 1 is Monday, 7 is Sunday. */
export const ISO_WEEKDAYS = [1, 2, 3, 4, 5, 6, 7] as const;

/** Minutes after midnight, so 1440 is the end of the day. */
export const MINUTES_PER_DAY = 1440;

/**
 * The hours a person works, in their organization's time zone. With `enabled`,
 * a notification written outside them is not emailed; the inbox still has it.
 */
export const emailHoursSchema = z
  .strictObject({
    enabled: z.boolean(),
    startMinute: z
      .number()
      .int()
      .min(0)
      .max(MINUTES_PER_DAY - 1),
    endMinute: z.number().int().min(1).max(MINUTES_PER_DAY),
    days: z
      .array(z.number().int().min(1).max(7))
      .min(1)
      .max(7)
      .refine((days) => new Set(days).size === days.length, {
        message: "Each day may appear once",
      }),
  })
  .refine(({ startMinute, endMinute }) => startMinute < endMinute, {
    message: "Working hours must end after they start",
    path: ["endMinute"],
  });

export type EmailHours = z.infer<typeof emailHoursSchema>;

/** Monday to Friday, 8 AM to 6 PM, off until the person turns it on. */
export const DEFAULT_EMAIL_HOURS: EmailHours = {
  enabled: false,
  startMinute: 8 * 60,
  endMinute: 18 * 60,
  days: [1, 2, 3, 4, 5],
};
