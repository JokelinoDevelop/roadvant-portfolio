import { z } from "zod";

/**
 * Every outbox topic and its payload. Payloads carry ids only, never personal
 * data, and a `version` so a handler can tell an old message from a new one
 * while both are in flight during a deploy. Topic names are stored in the
 * outbox: never rename one that may still have messages.
 */
export const OUTBOX_TOPICS = {
  /** A delivery's stop plan changed, or the delivery was created with stops. */
  deliveryStopsChanged: "delivery.stops-changed",
  /** Driver notifications with pending pushes were written for a delivery. */
  deliveryPushesPending: "delivery.pushes-pending",
  /** A milestone moved the delivery's next stop. */
  deliveryNextStopChanged: "delivery.next-stop-changed",
  /** A driver request email dispatch was recorded (`queued`). */
  requestEmailQueued: "request-email.queued",
  /** Approach emails were recorded for a delivery's tracking-link recipients. */
  approachEmailQueued: "approach-email.queued",

  /*
   * Delivery facts: what happened, recorded by `deliveries`. Notifications
   * decide who is told (`notifications/delivery-events`).
   */

  /** A delivery was completed. */
  deliveryCompleted: "delivery.completed",
  /** The first arrival was recorded at a stop (not a correction). */
  stopArrived: "delivery.stop-arrived",
  /** The truck's stored ETA to a stop fell below the approach threshold. */
  stopApproaching: "delivery.stop-approaching",
  /** A driver tapped an arrival while the truck was far from the stop. */
  arrivalFarFromStop: "delivery.arrival-far-from-stop",
  /** A visit to a company zone that asks to be told was confirmed. */
  zoneEntered: "delivery.zone-entered",
  /** A visit to a company zone that asks to be told was closed. */
  zoneExited: "delivery.zone-exited",
  /** Proof of delivery was first saved for a stop. */
  proofUploaded: "delivery.proof-uploaded",
  /** A broker's team member wrote on the driver's thread. */
  brokerMessageSent: "delivery.broker-message-sent",
  /** A driver request was sent. */
  driverRequestSent: "driver-request.sent",
  /** A request was revoked, or its delivery cancelled or deleted. */
  driverRequestWithdrawn: "driver-request.withdrawn",
  /** The driver accepted a request. */
  driverRequestAccepted: "driver-request.accepted",
  /** The driver declined a request. */
  driverRequestDeclined: "driver-request.declined",
  /** The stops of the accepted driver's delivery changed. */
  driverRequestStopsChanged: "driver-request.stops-changed",
  /** A check-in was requested of the driver. */
  checkInRequested: "check-in.requested",
  /** The driver answered a check-in. */
  checkInAnswered: "check-in.answered",
  /** A check-in expired without a reply. */
  checkInUnanswered: "check-in.unanswered",
} as const;

const deliveryMessageSchema = z.object({
  version: z.literal(1),
  deliveryId: z.uuid(),
});

/**
 * A fact about a delivery: the ids it is about and who caused it (a member,
 * a driver, or nobody when the system did). Times are carried only where a
 * notification's dedupe window depends on when the fact happened.
 */
const deliveryFactSchema = deliveryMessageSchema.extend({
  actorId: z.uuid().nullable(),
});

const stopFactSchema = deliveryFactSchema.extend({ stopId: z.uuid() });

const requestFactSchema = deliveryFactSchema.extend({ requestId: z.uuid() });

const checkInFactSchema = deliveryFactSchema.extend({ checkInId: z.uuid() });

const zoneFactSchema = deliveryFactSchema.extend({
  zoneId: z.uuid(),
  visitId: z.uuid(),
});

export const outboxPayloadSchemas = {
  [OUTBOX_TOPICS.deliveryStopsChanged]: deliveryMessageSchema,
  [OUTBOX_TOPICS.deliveryPushesPending]: deliveryMessageSchema,
  [OUTBOX_TOPICS.deliveryNextStopChanged]: deliveryMessageSchema,
  [OUTBOX_TOPICS.requestEmailQueued]: z.object({
    version: z.literal(1),
    dispatchId: z.uuid(),
  }),
  [OUTBOX_TOPICS.approachEmailQueued]: deliveryMessageSchema,
  [OUTBOX_TOPICS.deliveryCompleted]: deliveryFactSchema,
  [OUTBOX_TOPICS.stopArrived]: stopFactSchema,
  [OUTBOX_TOPICS.stopApproaching]: stopFactSchema,
  [OUTBOX_TOPICS.arrivalFarFromStop]: stopFactSchema,
  [OUTBOX_TOPICS.zoneEntered]: zoneFactSchema,
  [OUTBOX_TOPICS.zoneExited]: zoneFactSchema,
  [OUTBOX_TOPICS.proofUploaded]: stopFactSchema,
  [OUTBOX_TOPICS.brokerMessageSent]: requestFactSchema.extend({
    sentAt: z.iso.datetime(),
  }),
  [OUTBOX_TOPICS.driverRequestSent]: requestFactSchema.extend({
    /** The driver was put on the load directly; there is nothing to accept. */
    assigned: z.boolean().optional(),
  }),
  [OUTBOX_TOPICS.driverRequestWithdrawn]: requestFactSchema,
  [OUTBOX_TOPICS.driverRequestAccepted]: requestFactSchema,
  [OUTBOX_TOPICS.driverRequestDeclined]: requestFactSchema,
  [OUTBOX_TOPICS.driverRequestStopsChanged]: requestFactSchema.extend({
    changedAt: z.iso.datetime(),
  }),
  [OUTBOX_TOPICS.checkInRequested]: checkInFactSchema,
  [OUTBOX_TOPICS.checkInAnswered]: checkInFactSchema,
  [OUTBOX_TOPICS.checkInUnanswered]: checkInFactSchema,
} as const;

/** The facts the notifications handler subscribes to. */
export const DELIVERY_FACT_TOPICS = [
  OUTBOX_TOPICS.deliveryCompleted,
  OUTBOX_TOPICS.stopArrived,
  OUTBOX_TOPICS.stopApproaching,
  OUTBOX_TOPICS.arrivalFarFromStop,
  OUTBOX_TOPICS.zoneEntered,
  OUTBOX_TOPICS.zoneExited,
  OUTBOX_TOPICS.proofUploaded,
  OUTBOX_TOPICS.brokerMessageSent,
  OUTBOX_TOPICS.driverRequestSent,
  OUTBOX_TOPICS.driverRequestWithdrawn,
  OUTBOX_TOPICS.driverRequestAccepted,
  OUTBOX_TOPICS.driverRequestDeclined,
  OUTBOX_TOPICS.driverRequestStopsChanged,
  OUTBOX_TOPICS.checkInRequested,
  OUTBOX_TOPICS.checkInAnswered,
  OUTBOX_TOPICS.checkInUnanswered,
] as const;

export type DeliveryFactTopic = (typeof DELIVERY_FACT_TOPICS)[number];

export type OutboxTopic = keyof typeof outboxPayloadSchemas;

export type OutboxPayload<T extends OutboxTopic> = z.input<
  (typeof outboxPayloadSchemas)[T]
>;

/**
 * Handler (consumer) names. The inbox records deliveries per consumer, so a
 * name is permanent: renaming one makes every past message look new.
 */
export const OUTBOX_CONSUMERS = {
  stopGeocoding: "stop-geocoding",
  drivingDistance: "driving-distance",
  remainingDistance: "remaining-distance",
  geofenceEvaluation: "geofence-evaluation",
  driverPush: "driver-push",
  requestEmail: "request-email",
  approachEmail: "approach-email",
  deliveryNotifications: "delivery-notifications",
} as const;
