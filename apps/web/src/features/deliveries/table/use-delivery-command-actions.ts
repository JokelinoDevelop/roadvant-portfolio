import { Copy } from "lucide-react";
import { createElement, useMemo } from "react";

import { useCommandMenuActions } from "@/components/app/command-menu";
import type { CommandMenuAction } from "@/components/app/command-menu";

import type { DeliveryListItem } from "../deliveries.types";
import type { DeliveryQuickAction } from "./deliveries-quick-actions";
import { deliveryQuickActions } from "./deliveries-quick-actions";
import { quickActionIcon } from "./deliveries-row-actions";

type UseDeliveryCommandActionsOptions = {
  peekedRow: DeliveryListItem | undefined;
  runAction: (action: DeliveryQuickAction, row: DeliveryListItem) => void;
  /** Absent when the actor cannot duplicate deliveries. */
  showDuplicate: ((row: DeliveryListItem) => void) | undefined;
};

/** Offers the previewed delivery's allowed actions in the ⌘K menu. */
export function useDeliveryCommandActions({
  peekedRow,
  runAction,
  showDuplicate,
}: UseDeliveryCommandActionsOptions) {
  const commandActions = useMemo<CommandMenuAction[]>(
    () =>
      peekedRow
        ? [
            ...deliveryQuickActions(peekedRow).map(({ action, label }) => ({
              icon: quickActionIcon(action),
              id: `${peekedRow.id}:${action}`,
              label: `${label} · ${peekedRow.loadNumber}`,
              onSelect: () => runAction(action, peekedRow),
            })),
            ...(showDuplicate
              ? [
                  {
                    icon: createElement(Copy),
                    id: `${peekedRow.id}:duplicate`,
                    label: `Duplicate · ${peekedRow.loadNumber}`,
                    onSelect: () => showDuplicate(peekedRow),
                  },
                ]
              : []),
          ]
        : [],
    [peekedRow, runAction, showDuplicate]
  );

  useCommandMenuActions(commandActions);
}
