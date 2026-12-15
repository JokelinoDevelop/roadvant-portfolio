import type { Notification } from "./notifications.types";

/** The delivery page's section ids that notifications point into. */
const TRACKING_SECTION = "tracking";
const DRIVER_SECTION = "delivery-driver-heading";

/**
 * Where on its delivery's page a notification opens: the stop it is about,
 * the tracking map for lateness, lost location, zones and check-ins, or the driver section for
 * a request's answer. Undefined opens the top of the page.
 */
export function notificationAnchor(
  notification: Notification
): string | undefined {
  switch (notification.kind) {
    case "stop_arrived":
    case "proof_uploaded":
    case "arrival_far_from_stop": {
      return `delivery-stop-${notification.payload.stopId}`;
    }

    case "running_late":
    case "location_lost":
    case "approaching_stop":
    case "zone_entered":
    case "zone_exited":
    case "check_in_answered":
    case "check_in_unanswered": {
      return TRACKING_SECTION;
    }

    case "request_accepted":
    case "request_declined":
    case "request_expired": {
      return DRIVER_SECTION;
    }

    default: {
      return undefined;
    }
  }
}
