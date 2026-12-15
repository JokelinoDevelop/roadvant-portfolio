import { DRIVER_NOTIFICATION_KINDS } from "@roadvant/shared/notifications";
import type { NotificationContent } from "@roadvant/shared/notifications";

export type DriverNotificationContent = Extract<
  NotificationContent,
  {
    kind:
      | "driver_request_received"
      | "driver_request_withdrawn"
      | "driver_stops_changed"
      | "driver_message_received"
      | "driver_check_in_requested";
  }
>;

/**
 * What a driver push says. It can show on a locked screen, so it names the
 * load and a short phrase only: never a customer, address or message text.
 */
export function driverPushText({ kind, payload }: DriverNotificationContent) {
  switch (kind) {
    case "driver_request_received": {
      return {
        title: payload.assigned ? "New load assigned" : "New load request",
        body: `Load ${payload.loadNumber}`,
      };
    }

    case "driver_request_withdrawn": {
      return {
        title: "Load withdrawn",
        body: `Load ${payload.loadNumber} is no longer yours to run`,
      };
    }

    case "driver_stops_changed": {
      return {
        title: "Stops changed",
        body: `The stops on load ${payload.loadNumber} changed`,
      };
    }

    case "driver_message_received": {
      return {
        title: "New message",
        body: `About load ${payload.loadNumber}`,
      };
    }

    // No action buttons: the driver answers in the app, once stopped.
    case "driver_check_in_requested": {
      return {
        title: "Check-in requested",
        body: `Check in on load ${payload.loadNumber} when you're stopped`,
      };
    }

    default: {
      return kind satisfies never;
    }
  }
}

const DRIVER_KINDS = new Set<string>(DRIVER_NOTIFICATION_KINDS);

/** Driver kinds are the ones pushed to a phone. */
export function isDriverNotification(
  content: NotificationContent
): content is DriverNotificationContent {
  return DRIVER_KINDS.has(content.kind);
}
