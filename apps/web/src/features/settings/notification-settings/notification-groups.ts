import type { NotificationKind } from "@roadvant/shared/notifications";

export type NotificationGroupLabel = "Loads" | "Drivers" | "Zones" | "Other";

const groupOfKind: Partial<Record<NotificationKind, NotificationGroupLabel>> = {
  running_late: "Loads",
  stop_arrived: "Loads",
  approaching_stop: "Loads",
  arrival_far_from_stop: "Loads",
  delivery_completed: "Loads",
  proof_uploaded: "Loads",
  location_lost: "Loads",
  request_accepted: "Drivers",
  request_declined: "Drivers",
  request_expired: "Drivers",
  check_in_answered: "Drivers",
  check_in_unanswered: "Drivers",
  zone_entered: "Zones",
  zone_exited: "Zones",
};

const groupOrder: NotificationGroupLabel[] = [
  "Loads",
  "Drivers",
  "Zones",
  "Other",
];

/**
 * The settings rows under Loads, Drivers and Zones, each keeping its index in
 * the saved list; a kind added later shows under Other until it is placed.
 */
export function groupNotificationKinds<T extends { kind: NotificationKind }>(
  rows: readonly T[]
) {
  return groupOrder
    .map((label) => ({
      label,
      kinds: rows.filter((row) => (groupOfKind[row.kind] ?? "Other") === label),
    }))
    .filter((group) => group.kinds.length > 0);
}
