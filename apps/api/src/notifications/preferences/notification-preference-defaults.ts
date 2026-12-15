import type { BrokerNotificationKind } from "@roadvant/shared/notifications";

/** Kinds emailed unless the person turns it off: the ones that need action. */
const EMAILED_BY_DEFAULT = new Set<BrokerNotificationKind>([
  "request_declined",
  "request_expired",
  "running_late",
  "check_in_unanswered",
]);

/** A person's choice for one kind: shown in the inbox, and also emailed. */
export type NotificationChoice = { inApp: boolean; email: boolean };

/**
 * The choice that applies: the stored one, or else the default. Every kind
 * is in the inbox by default. Email needs the inbox: a muted kind is neither
 * shown nor emailed.
 */
export function effectiveChoice(
  kind: BrokerNotificationKind,
  stored: NotificationChoice | null
): NotificationChoice {
  const inApp = stored?.inApp ?? true;
  const email = stored?.email ?? EMAILED_BY_DEFAULT.has(kind);

  return { inApp, email: inApp && email };
}
