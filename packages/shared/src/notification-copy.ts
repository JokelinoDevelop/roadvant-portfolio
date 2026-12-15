import { CHECK_IN_ANSWER_LABELS } from "@roadvant/shared/check-ins";
import type { CheckInAnswer } from "@roadvant/shared/check-ins";
import { DRIVER_NOTIFICATION_KINDS } from "@roadvant/shared/notifications";
import type {
  BrokerNotificationKind,
  DriverNotificationKind,
  NotificationContent,
} from "@roadvant/shared/notifications";

type DriverNotificationContent = Extract<
  NotificationContent,
  { kind: DriverNotificationKind }
>;

const DRIVER_KINDS = new Set<string>(DRIVER_NOTIFICATION_KINDS);

function isDriverNotificationContent(
  notification: NotificationContent
): notification is DriverNotificationContent {
  return DRIVER_KINDS.has(notification.kind);
}

/*
 * What notifications say, in one place: the web inbox, its toast and the
 * notification email all read these, so the words never drift apart.
 */

/** The driver by name when the roster knows them, else by their email. */
function requestDriver(payload: { driverEmail: string; driverName?: string }) {
  return payload.driverName ?? payload.driverEmail;
}

/** The one sentence a notification reads as, from its kind and payload. */
export function notificationSentence(
  notification: NotificationContent
): string {
  if (isDriverNotificationContent(notification)) {
    return driverNotificationSentence(notification);
  }

  const { loadNumber } = notification.payload;

  switch (notification.kind) {
    case "request_accepted": {
      return `${requestDriver(notification.payload)} accepted ${loadNumber}.`;
    }

    case "request_declined": {
      return `${requestDriver(notification.payload)} declined ${loadNumber}.`;
    }

    case "request_expired": {
      return `${requestDriver(notification.payload)} did not answer the request for ${loadNumber}.`;
    }

    case "stop_arrived": {
      return `The driver arrived at ${notification.payload.stopLabel} on ${loadNumber}.`;
    }

    case "delivery_completed": {
      return `${loadNumber} was completed.`;
    }

    case "running_late": {
      const { stopLabel, offRouteMinutes, stoppedMinutes } =
        notification.payload;

      if (offRouteMinutes) {
        return `${loadNumber} is running late for ${stopLabel} and has been off its route for ${offRouteMinutes} min.`;
      }

      return stoppedMinutes
        ? `${loadNumber} is running late for ${stopLabel} and has been stopped for ${stoppedMinutes} min.`
        : `${loadNumber} is running late for ${stopLabel}.`;
    }

    case "location_lost": {
      return `Tracking for ${loadNumber} has gone quiet.`;
    }

    case "proof_uploaded": {
      return `Proof of delivery was saved for ${notification.payload.stopLabel} on ${loadNumber}.`;
    }

    case "approaching_stop": {
      return `${loadNumber} is about 30 minutes from ${notification.payload.stopLabel}.`;
    }

    case "arrival_far_from_stop": {
      return `Arrival at ${notification.payload.stopLabel} on ${loadNumber} was tapped far from the stop.`;
    }

    case "zone_entered": {
      return `The truck on ${loadNumber} entered ${notification.payload.zoneName}.`;
    }

    case "zone_exited": {
      return `The truck on ${loadNumber} left ${notification.payload.zoneName}.`;
    }

    case "check_in_answered": {
      const { answer, delayMinutes } = notification.payload;

      return `The driver replied on ${loadNumber}: ${checkInAnswerPhrase(answer, delayMinutes)}.`;
    }

    case "check_in_unanswered": {
      return `No reply from the driver on ${loadNumber}. Call them.`;
    }

    default: {
      return notification satisfies never;
    }
  }
}

/** What a driver notification says, as the inbox would read it. */
function driverNotificationSentence(
  notification: DriverNotificationContent
): string {
  const { loadNumber } = notification.payload;

  switch (notification.kind) {
    case "driver_request_received": {
      return notification.payload.assigned
        ? `You were assigned load ${loadNumber}.`
        : `New load request: ${loadNumber}.`;
    }

    case "driver_request_withdrawn": {
      return `${loadNumber} is no longer yours to run.`;
    }

    case "driver_stops_changed": {
      return `The stops on ${loadNumber} changed.`;
    }

    case "driver_message_received": {
      return `New message about ${loadNumber}.`;
    }

    case "driver_check_in_requested": {
      return `Check in on ${loadNumber} when you're stopped.`;
    }

    default: {
      return notification satisfies never;
    }
  }
}

const TITLES: Record<NotificationContent["kind"], string> = {
  request_accepted: "Request accepted",
  request_declined: "Request declined",
  request_expired: "Request expired",
  stop_arrived: "Arrived at a stop",
  delivery_completed: "Load delivered",
  running_late: "Running late",
  location_lost: "Location lost",
  proof_uploaded: "Proof of delivery saved",
  approaching_stop: "Approaching a stop",
  arrival_far_from_stop: "Arrival tapped far from the stop",
  zone_entered: "Entered a zone",
  zone_exited: "Left a zone",
  check_in_answered: "Driver checked in",
  check_in_unanswered: "No reply to a check-in",
  driver_request_received: "New load request",
  driver_request_withdrawn: "Load withdrawn",
  driver_stops_changed: "Stops changed",
  driver_message_received: "New message",
  driver_check_in_requested: "Check-in requested",
};

/** A short headline for a notification kind, such as an email subject or a settings row. */
export function notificationTitle(kind: NotificationContent["kind"]) {
  return TITLES[kind];
}

const DESCRIPTIONS: Record<BrokerNotificationKind, string> = {
  request_accepted: "The driver took the load you sent them",
  request_declined: "So you can send the load to someone else",
  request_expired: "Nobody answered the request in time",
  stop_arrived: "The first arrival at each stop",
  delivery_completed: "The last stop is done and the load is closed",
  running_late: "The expected arrival passes the end of the window",
  location_lost: "The driver's phone stopped sending its location",
  proof_uploaded: "The first proof of delivery saved at a stop",
  approaching_stop: "About 30 minutes before the truck reaches a stop",
  arrival_far_from_stop: "The driver tapped Arrived away from the stop",
  zone_entered: "Only zones set to tell you when a truck enters",
  zone_exited: "Only zones set to tell you when a truck leaves",
  check_in_answered: "The driver replied to a check-in",
  check_in_unanswered: "A check-in went unanswered: time to call the driver",
};

/** When a broker notification kind is sent, for its settings row. */
export function notificationDescription(kind: BrokerNotificationKind) {
  return DESCRIPTIONS[kind];
}

/**
 * A check-in answer as a phrase, with the delay when the driver gave one:
 * "stuck in traffic, about 30 min late". 90 stands for 90 minutes or more.
 */
export function checkInAnswerPhrase(
  answer: CheckInAnswer,
  delayMinutes: number | null | undefined
) {
  const label = CHECK_IN_ANSWER_LABELS[answer].toLowerCase();

  if (!delayMinutes) {
    return label;
  }

  const delay = delayMinutes >= 90 ? "90+ min" : `about ${delayMinutes} min`;

  return `${label}, ${delay} late`;
}
