import type { Href } from "expo-router";
import { z } from "zod";

/**
 * What every driver push carries in its data, as the API sends it, and the
 * phone's own local notifications (`near_pickup`, and the check-in reminder
 * once stopped) in the same shape.
 */
export const pushDataSchema = z.object({
  kind: z.enum([
    "driver_request_received",
    "driver_request_withdrawn",
    "driver_stops_changed",
    "driver_message_received",
    "driver_check_in_requested",
    "near_pickup",
  ]),
  requestId: z.uuid(),
});

export type PushData = z.infer<typeof pushDataSchema>;

/** Where a push leads: the route to open and its path as `usePathname` reports it. */
export type NotificationTarget = { href: Href; path: string };

/**
 * The screen a push opens. The screens show the invalid-link state for a
 * request the driver can no longer see, so a stale push lands there.
 */
export function notificationTarget({
  kind,
  requestId,
}: PushData): NotificationTarget {
  switch (kind) {
    case "driver_request_received": {
      return {
        href: {
          pathname: "/(app)/requests/[requestId]",
          params: { requestId },
        },
        path: `/requests/${requestId}`,
      };
    }

    // The delivery screen shows a waiting check-in and asks once stopped.
    case "driver_request_withdrawn":
    case "driver_stops_changed":
    case "driver_check_in_requested":
    case "near_pickup": {
      return {
        href: {
          pathname: "/(app)/deliveries/[requestId]",
          params: { requestId },
        },
        path: `/deliveries/${requestId}`,
      };
    }

    case "driver_message_received": {
      return {
        href: {
          pathname: "/(app)/deliveries/[requestId]/messages",
          params: { requestId },
        },
        path: `/deliveries/${requestId}/messages`,
      };
    }

    default: {
      return kind satisfies never;
    }
  }
}
