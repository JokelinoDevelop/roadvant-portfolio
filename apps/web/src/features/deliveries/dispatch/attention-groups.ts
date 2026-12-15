import type { DeliveryListItem } from "../deliveries.types";
import type { AttentionReason } from "../shared/attention-reasons";

/**
 * The Needs attention queue's groups, most urgent first: the same ranking
 * the API orders the queue by (`urgencyOrder` in the delivery attention
 * rules), so each heading falls where the rows change.
 */
export const attentionGroups = [
  "late",
  "running_late",
  "no_driver",
  "not_reporting",
  "messages",
  "stop_times",
] as const;

export type AttentionGroup = (typeof attentionGroups)[number];

export const attentionGroupLabels: Record<AttentionGroup, string> = {
  late: "Late",
  messages: "Messages",
  no_driver: "No driver",
  not_reporting: "Driver not reporting",
  running_late: "Running late",
  stop_times: "Check stop times",
};

/** A closed load's reasons belong to To close out, not to the queue. */
const groupOfReason: Record<AttentionReason["kind"], AttentionGroup | null> = {
  arrival_far_from_stop: "stop_times",
  detention_to_review: null,
  inside_restricted_zone: "stop_times",
  late: "late",
  missing_proof_of_delivery: null,
  no_driver: "no_driver",
  no_location: "not_reporting",
  request_declined: "no_driver",
  request_expired: "no_driver",
  running_late: "running_late",
  unread_messages: "messages",
  visited_out_of_order: "stop_times",
  // An open load whose request is waiting has nothing to group by.
};

type AttentionFields = Pick<DeliveryListItem, "attentionReasons">;

/**
 * The reason a load is listed for: its most urgent one. A load with several
 * reasons appears once, under this one's group.
 */
export function leadingReason({
  attentionReasons,
}: AttentionFields): { group: AttentionGroup; reason: AttentionReason } | null {
  let leading: { group: AttentionGroup; reason: AttentionReason } | null = null;

  for (const reason of attentionReasons) {
    const group = groupOfReason[reason.kind];

    if (
      group !== null &&
      (leading === null ||
        attentionGroups.indexOf(group) < attentionGroups.indexOf(leading.group))
    ) {
      leading = { group, reason };
    }
  }

  return leading;
}

export function attentionGroupOf(row: AttentionFields): AttentionGroup | null {
  return leadingReason(row)?.group ?? null;
}
