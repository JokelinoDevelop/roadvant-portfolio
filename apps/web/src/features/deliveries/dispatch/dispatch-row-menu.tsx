import { AlarmClock, AlarmClockOff, Copy } from "lucide-react";

import { RowMoreMenu } from "@/components/table/row-more-menu";
import {
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";

import type { DeliveryListItem } from "../deliveries.types";
import { deliveryQuickActions } from "../table/deliveries-quick-actions";
import type { DeliveryQuickAction } from "../table/deliveries-quick-actions";
import { quickActionIcon } from "../table/deliveries-row-actions";
import { leadingReason } from "./attention-groups";

/** How long a row's menu can set its load aside for. */
export type SnoozeFor = "hour" | "tomorrow";

/** Sets a load aside in Needs attention, or brings it back with `null`. */
export type RowSnooze = (
  row: DeliveryListItem,
  until: SnoozeFor | null
) => void;

type DispatchRowMenuProps = {
  row: DeliveryListItem;
  onAction: (action: DeliveryQuickAction, row: DeliveryListItem) => void;
  /** Absent when the role may not create deliveries. */
  onDuplicate?: (row: DeliveryListItem) => void;
  snooze?: RowSnooze;
};

/**
 * What else can be done with a load from its row: the steps it allows now,
 * setting it aside while it needs attention, and a copy of it. Nothing to
 * offer draws nothing; the row itself opens the load.
 */
export function DispatchRowMenu({
  row,
  onAction,
  onDuplicate,
  snooze,
}: DispatchRowMenuProps) {
  const quickActions = deliveryQuickActions(row);
  // Whoever may change the load may set it aside.
  const canSnooze = snooze !== undefined && row.allowedActions.includes("edit");
  const snoozed = row.attentionSnoozedUntil !== null;
  const snoozable = canSnooze && !snoozed && leadingReason(row) !== null;
  const hasSnooze = snoozable || (canSnooze && snoozed);

  if (quickActions.length === 0 && !onDuplicate && !hasSnooze) {
    return null;
  }

  return (
    <RowMoreMenu
      contentClassName="w-52"
      label={`More actions for ${row.loadNumber}`}
    >
      {quickActions.map(({ action, label }) => (
        <DropdownMenuItem key={action} onClick={() => onAction(action, row)}>
          {quickActionIcon(action)}
          {label}
        </DropdownMenuItem>
      ))}
      {quickActions.length > 0 && hasSnooze ? <DropdownMenuSeparator /> : null}
      {snoozable ? (
        <>
          <DropdownMenuItem onClick={() => snooze?.(row, "hour")}>
            <AlarmClock aria-hidden="true" />
            Snooze for 1 hour
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => snooze?.(row, "tomorrow")}>
            <AlarmClock aria-hidden="true" />
            Snooze until tomorrow
          </DropdownMenuItem>
        </>
      ) : null}
      {canSnooze && snoozed ? (
        <DropdownMenuItem onClick={() => snooze?.(row, null)}>
          <AlarmClockOff aria-hidden="true" />
          End snooze
        </DropdownMenuItem>
      ) : null}
      {(quickActions.length > 0 || hasSnooze) && onDuplicate ? (
        <DropdownMenuSeparator />
      ) : null}
      {onDuplicate ? (
        <DropdownMenuItem onClick={() => onDuplicate(row)}>
          <Copy aria-hidden="true" />
          Duplicate
        </DropdownMenuItem>
      ) : null}
    </RowMoreMenu>
  );
}
