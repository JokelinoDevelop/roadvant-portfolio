import { notificationNeedsAction } from "@roadvant/shared/notifications";

import type { Notification } from "./notifications.types";

/**
 * Whether a notification waits on the office: a driver who said no or
 * nothing, a load running late, a truck gone quiet. These lead the bell,
 * are coloured as warnings and are the only ones that interrupt with a toast.
 */
export function needsAction(kind: Notification["kind"]) {
  return notificationNeedsAction(kind);
}

/** What a notification's colour says: act on it, good news, or just news. */
export type NotificationTone = "action" | "good" | "neutral";

const GOOD_KINDS = new Set<Notification["kind"]>([
  "request_accepted",
  "delivery_completed",
  "proof_uploaded",
  "check_in_answered",
]);

export function notificationTone(kind: Notification["kind"]): NotificationTone {
  if (needsAction(kind)) {
    return "action";
  }

  return GOOD_KINDS.has(kind) ? "good" : "neutral";
}
