import {
  Copy,
  DoorOpen,
  ExternalLink,
  MapPin,
  Plus,
  UserRoundPlus,
} from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";

import type { DeliveryListItem } from "../deliveries.types";
import { deliveryQuickActions } from "./deliveries-quick-actions";
import type { DeliveryQuickAction } from "./deliveries-quick-actions";

const actionIcons: Record<DeliveryQuickAction, ReactNode> = {
  add_stops: <Plus aria-hidden="true" />,
  record_arrival: <MapPin aria-hidden="true" />,
  record_departure: <DoorOpen aria-hidden="true" />,
  send_request: <UserRoundPlus aria-hidden="true" />,
};

/** The icon a quick action shows, also in the ⌘K menu. */
export function quickActionIcon(action: DeliveryQuickAction) {
  return actionIcons[action];
}

type DeliveriesRowActionsProps = {
  row: DeliveryListItem;
  onAction: (action: DeliveryQuickAction, row: DeliveryListItem) => void;
  onOpen: (row: DeliveryListItem) => void;
  onDuplicate?: (row: DeliveryListItem) => void;
};

/**
 * Hover actions over the end of a row. Always in the DOM so keyboard and
 * screen-reader users reach them; shown on row hover or focus within.
 */
export function DeliveriesRowActions({
  row,
  onAction,
  onOpen,
  onDuplicate,
}: DeliveriesRowActionsProps) {
  return (
    <div className="bg-muted group-aria-selected/row:bg-selected absolute inset-y-0 right-3 flex items-center gap-1 pl-1 opacity-0 group-hover/row:opacity-100 focus-within:opacity-100">
      {/* Fades the row's content out under the actions. */}
      <span
        aria-hidden="true"
        className="to-muted group-aria-selected/row:to-selected absolute inset-y-0 -left-6 w-6 bg-linear-to-r from-transparent"
      />
      <QuickActionButtons onAction={onAction} row={row} />
      {onDuplicate ? (
        <Button
          aria-label={`Duplicate ${row.loadNumber}`}
          onClick={(event) => {
            event.stopPropagation();
            onDuplicate(row);
          }}
          size="icon-xs"
          title="Duplicate"
          variant="outline"
        >
          <Copy aria-hidden="true" />
        </Button>
      ) : null}
      <Button
        aria-label={`Open ${row.loadNumber}`}
        onClick={(event) => {
          event.stopPropagation();
          onOpen(row);
        }}
        size="icon-xs"
        variant="outline"
      >
        <ExternalLink aria-hidden="true" />
      </Button>
    </div>
  );
}

type QuickActionButtonsProps = {
  row: DeliveryListItem;
  onAction: (action: DeliveryQuickAction, row: DeliveryListItem) => void;
};

/** The row's allowed quick actions as buttons, for the row and the preview. */
export function QuickActionButtons({ row, onAction }: QuickActionButtonsProps) {
  return deliveryQuickActions(row).map(({ action, label }) => (
    <Button
      key={action}
      onClick={(event) => {
        event.stopPropagation();
        onAction(action, row);
      }}
      size="xs"
      variant="outline"
    >
      {actionIcons[action]}
      {label}
    </Button>
  ));
}
