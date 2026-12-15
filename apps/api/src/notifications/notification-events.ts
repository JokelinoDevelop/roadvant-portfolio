import type { CheckInAnswer } from "@roadvant/shared/check-ins";

import type {
  BrokerNotificationEvent,
  NotificationEvent,
} from "./notification.schema";

/*
 * One builder per broker notification kind. Each fixes the occurrence's
 * dedupe key: the same occurrence always builds the same key, so it notifies
 * once however many times it is written.
 */

type DriverRequestOccurrence = {
  requestId: string;
  deliveryId: string;
  loadNumber: string;
  driverEmail: string;
  /** The driver's name on the roster; null for an email nobody there has. */
  driverName: string | null;
};

/** Names the driver when the roster knows them, else only their email. */
function driverRequestPayload({
  loadNumber,
  driverEmail,
  driverName,
}: Pick<DriverRequestOccurrence, "loadNumber" | "driverEmail" | "driverName">) {
  return driverName === null
    ? { loadNumber, driverEmail }
    : { loadNumber, driverEmail, driverName };
}

type StopOccurrence = {
  deliveryId: string;
  stopId: string;
  loadNumber: string;
  stopLabel: string;
};

type DeliveryOccurrence = {
  deliveryId: string;
  loadNumber: string;
};

/** The driver accepted or declined; one per request and decision. */
export function requestDecisionNotification(
  decision: "accepted" | "declined",
  occurrence: DriverRequestOccurrence
): BrokerNotificationEvent {
  const kind =
    decision === "accepted" ? "request_accepted" : "request_declined";

  return {
    kind,
    deliveryId: occurrence.deliveryId,
    dedupeKey: `${kind}:${occurrence.requestId}`,
    payload: driverRequestPayload(occurrence),
  };
}

/** A pending request passed its expiry unanswered; once per request. */
export function requestExpiredNotification(
  occurrence: DriverRequestOccurrence
): BrokerNotificationEvent {
  return {
    kind: "request_expired",
    deliveryId: occurrence.deliveryId,
    dedupeKey: `request_expired:${occurrence.requestId}`,
    payload: driverRequestPayload(occurrence),
  };
}

/** The first arrival recorded at a stop; corrections never notify again. */
export function stopArrivedNotification({
  deliveryId,
  stopId,
  loadNumber,
  stopLabel,
}: StopOccurrence): BrokerNotificationEvent {
  return {
    kind: "stop_arrived",
    deliveryId,
    dedupeKey: `stop_arrived:${stopId}`,
    payload: { loadNumber, stopId, stopLabel },
  };
}

/** The delivery was completed; once per delivery. */
export function deliveryCompletedNotification({
  deliveryId,
  loadNumber,
}: DeliveryOccurrence): BrokerNotificationEvent {
  return {
    kind: "delivery_completed",
    deliveryId,
    dedupeKey: `delivery_completed:${deliveryId}`,
    payload: { loadNumber },
  };
}

type RunningLatePayload = {
  loadNumber: string;
  stopId: string;
  stopLabel: string;
  offRouteMinutes?: number;
  stoppedMinutes?: number;
};

/**
 * The projected arrival passed the stop's window. Once per stop: running late
 * again for the same stop does not notify, a later stop does.
 */
export function runningLateNotification({
  deliveryId,
  stopId,
  loadNumber,
  stopLabel,
  offRouteMinutes,
  stoppedMinutes,
}: StopOccurrence & {
  offRouteMinutes?: number | null;
  stoppedMinutes?: number | null;
}): BrokerNotificationEvent {
  const payload: RunningLatePayload = { loadNumber, stopId, stopLabel };

  // Off route and stopped are context for the delay, never alerts of their own.
  if (offRouteMinutes) {
    payload.offRouteMinutes = offRouteMinutes;
  }

  if (stoppedMinutes) {
    payload.stoppedMinutes = stoppedMinutes;
  }

  return {
    kind: "running_late",
    deliveryId,
    dedupeKey: `running_late:${deliveryId}:${stopId}`,
    payload,
  };
}

/**
 * Tracking went silent. Keyed by the last signal, so one silence notifies
 * once and a new silence after the phone reports again notifies again.
 */
export function locationLostNotification({
  deliveryId,
  loadNumber,
  lastSignalAt,
}: DeliveryOccurrence & { lastSignalAt: Date }): BrokerNotificationEvent {
  return {
    kind: "location_lost",
    deliveryId,
    dedupeKey: `location_lost:${deliveryId}:${lastSignalAt.toISOString()}`,
    payload: { loadNumber },
  };
}

/** Proof of delivery was first saved for a stop; later edits do not notify. */
export function proofUploadedNotification({
  deliveryId,
  stopId,
  loadNumber,
  stopLabel,
}: StopOccurrence): BrokerNotificationEvent {
  return {
    kind: "proof_uploaded",
    deliveryId,
    dedupeKey: `proof_uploaded:${stopId}`,
    payload: { loadNumber, stopId, stopLabel },
  };
}

/*
 * Driver notifications, pushed to the driver's phone. Chat and stop edits
 * come in bursts, so their keys are per time window: a burst notifies once.
 */

/** Edits to a delivery's stops within this window notify the driver once. */
const STOPS_CHANGED_WINDOW_MS = 5 * 60_000;

/** Broker messages on one thread within this window notify the driver once. */
const MESSAGE_WINDOW_MS = 2 * 60_000;

type DriverAssignmentOccurrence = {
  requestId: string;
  deliveryId: string;
  loadNumber: string;
};

function windowOf(at: Date, windowMs: number) {
  return Math.floor(at.getTime() / windowMs);
}

/** A request was sent to the driver; once per request. */
export function driverRequestReceivedNotification({
  requestId,
  deliveryId,
  loadNumber,
  assigned = false,
}: DriverAssignmentOccurrence & {
  /** The driver was put on the load directly; there is nothing to accept. */
  assigned?: boolean;
}): NotificationEvent {
  return {
    kind: "driver_request_received",
    deliveryId,
    dedupeKey: `driver_request_received:${requestId}`,
    payload: assigned
      ? { loadNumber, requestId, assigned }
      : { loadNumber, requestId },
  };
}

/** The request was revoked, or its delivery cancelled; once per request. */
export function driverRequestWithdrawnNotification({
  requestId,
  deliveryId,
  loadNumber,
}: DriverAssignmentOccurrence): NotificationEvent {
  return {
    kind: "driver_request_withdrawn",
    deliveryId,
    dedupeKey: `driver_request_withdrawn:${requestId}`,
    payload: { loadNumber, requestId },
  };
}

/** The stops of the driver's accepted delivery changed; once per window. */
export function driverStopsChangedNotification({
  requestId,
  deliveryId,
  loadNumber,
  changedAt,
}: DriverAssignmentOccurrence & { changedAt: Date }): NotificationEvent {
  return {
    kind: "driver_stops_changed",
    deliveryId,
    dedupeKey: `driver_stops_changed:${requestId}:${windowOf(changedAt, STOPS_CHANGED_WINDOW_MS)}`,
    payload: { loadNumber, requestId },
  };
}

/** The broker's team wrote on the driver's thread; once per window. */
export function driverMessageReceivedNotification({
  requestId,
  deliveryId,
  loadNumber,
  sentAt,
}: DriverAssignmentOccurrence & { sentAt: Date }): NotificationEvent {
  return {
    kind: "driver_message_received",
    deliveryId,
    dedupeKey: `driver_message_received:${requestId}:${windowOf(sentAt, MESSAGE_WINDOW_MS)}`,
    payload: { loadNumber, requestId },
  };
}

/** The truck is about to reach a stop, by its stored ETA. Once per stop. */
export function approachingStopNotification({
  deliveryId,
  stopId,
  loadNumber,
  stopLabel,
}: StopOccurrence): BrokerNotificationEvent {
  return {
    kind: "approaching_stop",
    deliveryId,
    dedupeKey: `approaching:${deliveryId}:${stopId}`,
    payload: { loadNumber, stopId, stopLabel },
  };
}

/** An arrival was tapped while the truck was far from the stop. Once per stop. */
export function arrivalFarFromStopNotification({
  deliveryId,
  stopId,
  loadNumber,
  stopLabel,
}: StopOccurrence): BrokerNotificationEvent {
  return {
    kind: "arrival_far_from_stop",
    deliveryId,
    dedupeKey: `arrival_far:${deliveryId}:${stopId}`,
    payload: { loadNumber, stopId, stopLabel },
  };
}

type ZoneOccurrence = {
  deliveryId: string;
  loadNumber: string;
  zoneId: string;
  zoneName: string;
  /** The visit, so each stay in the zone notifies once. */
  visitId: string;
};

/** The truck entered a company zone that asks to be told (confirmed visit). */
export function zoneEnteredNotification({
  deliveryId,
  loadNumber,
  zoneId,
  zoneName,
  visitId,
}: ZoneOccurrence): BrokerNotificationEvent {
  return {
    kind: "zone_entered",
    deliveryId,
    dedupeKey: `zone_entered:${visitId}`,
    payload: { loadNumber, zoneId, zoneName },
  };
}

/** The truck left a company zone that asks to be told (closed visit). */
export function zoneExitedNotification({
  deliveryId,
  loadNumber,
  zoneId,
  zoneName,
  visitId,
}: ZoneOccurrence): BrokerNotificationEvent {
  return {
    kind: "zone_exited",
    deliveryId,
    dedupeKey: `zone_exited:${visitId}`,
    payload: { loadNumber, zoneId, zoneName },
  };
}

/*
 * Driver check-ins (`deliveries/check-ins`). Each check-in notifies once per
 * kind: its id is in every key.
 */

type CheckInOccurrence = DeliveryOccurrence & { checkInId: string };

/** A check-in was requested of the driver; pushed without action buttons. */
export function driverCheckInRequestedNotification({
  checkInId,
  requestId,
  deliveryId,
  loadNumber,
}: CheckInOccurrence & { requestId: string }): NotificationEvent {
  return {
    kind: "driver_check_in_requested",
    deliveryId,
    dedupeKey: `driver_check_in_requested:${checkInId}`,
    payload: { loadNumber, requestId },
  };
}

/** The driver answered a check-in. */
export function checkInAnsweredNotification({
  checkInId,
  deliveryId,
  loadNumber,
  answer,
  delayMinutes,
}: CheckInOccurrence & {
  answer: CheckInAnswer;
  delayMinutes: number | null;
}): BrokerNotificationEvent {
  return {
    kind: "check_in_answered",
    deliveryId,
    dedupeKey: `check_in_answered:${checkInId}`,
    payload:
      delayMinutes === null
        ? { loadNumber, answer }
        : { loadNumber, answer, delayMinutes },
  };
}

/** A check-in expired without a reply: time to call the driver. */
export function checkInUnansweredNotification({
  checkInId,
  deliveryId,
  loadNumber,
}: CheckInOccurrence): BrokerNotificationEvent {
  return {
    kind: "check_in_unanswered",
    deliveryId,
    dedupeKey: `check_in_unanswered:${checkInId}`,
    payload: { loadNumber },
  };
}
