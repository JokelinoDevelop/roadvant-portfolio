import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";

import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { useDialogState } from "@/components/app/use-dialog-state";
import { useOrganizationTimeZone } from "@/features/organizations/use-organization-time-zone";

import { useSnoozeAttention } from "../attention/snooze-attention.mutation";
import {
  snoozeForAnHour,
  snoozeUntilTomorrow,
} from "../attention/snooze-times";
import { deliveriesQueries } from "../deliveries.queries";
import type { DeliveryListItem } from "../deliveries.types";
import { DuplicateDeliveryDialog } from "../duplicate-delivery/duplicate-delivery-dialog";
import type { DuplicateSource } from "../duplicate-delivery/duplicate-delivery-dialog";
import { DispatchSchedule } from "../schedule/dispatch-schedule";
import type { ScheduleView } from "../schedule/dispatch-schedule";
import type { ResolvedDeliveryListSearch } from "../shared/delivery-list-search";
import { defaultDeliverySort } from "../shared/delivery-list-sort";
import type { DeliverySort } from "../shared/delivery-list-sort";
import type { DeliveryListView } from "../shared/delivery-list-views";
import { DeliveriesActiveFilters } from "../table/deliveries-filters";
import { DeliveriesQuickActionDialog } from "../table/deliveries-quick-action-dialog";
import type { ActiveQuickAction } from "../table/deliveries-quick-action-dialog";
import type { DeliveryQuickAction } from "../table/deliveries-quick-actions";
import { DispatchList } from "./dispatch-list";
import { DispatchMapLayout } from "./dispatch-map-layout";
import type { RowSnooze, SnoozeFor } from "./dispatch-row-menu";

const emptyDeliveries: DeliveryListItem[] = [];

type PendingSnooze = { row: DeliveryListItem; until: SnoozeFor | null };

/** The question before a load is set aside, or brought back. */
function snoozeQuestion({ row, until }: PendingSnooze) {
  if (until === null) {
    return {
      confirmLabel: "End snooze",
      description:
        "The load goes back into Needs attention now, if it still needs someone.",
      title: `End the snooze on ${row.loadNumber}?`,
    };
  }

  return {
    confirmLabel: "Snooze",
    description:
      "The load leaves Needs attention and its count for everyone until then. It comes back by itself if it still needs someone.",
    title: `Snooze ${row.loadNumber} ${until === "hour" ? "for 1 hour" : "until tomorrow"}?`,
  };
}

export type DispatchBoardHandlers = {
  onStatusChange: (status: DeliveryListView) => void;
  onCarrierChange: (carrierId: string | undefined) => void;
  onCustomerChange: (customerId: string | undefined) => void;
  /** One of the organization's own drivers, or undefined for any. */
  onDriverChange: (rosterDriverId: string | undefined) => void;
  /** A day the next stop is due ("2026-12-04"), or undefined for any. */
  onDayChange: (day: string | undefined) => void;
  /** A chosen ordering, or undefined for the view's default. */
  onSortChange: (sort: DeliverySort | undefined) => void;
  /** Empties the list's filters and search, for the empty state. */
  onClearFilters: () => void;
  /** Drops the filter chips, keeping the tab and the search text. */
  onClearAppliedFilters: () => void;
  onOpenDelivery: (id: string) => void;
  /** Selects a load on the map layout, or clears the selection. */
  onPeek: (id?: string) => void;
  /** The days the schedule shows: its first day and a day or a week. */
  onScheduleViewChange: (view: ScheduleView) => void;
};

type DispatchBoardProps = DispatchBoardHandlers & {
  organizationId: string;
  canCreateDeliveries: boolean;
  search: ResolvedDeliveryListSearch;
  hasFilters: boolean;
  /** No load has ever been booked. */
  firstRun: boolean;
};

/**
 * The board under the page header: the loads as a table in a card, or in
 * the map layout a narrow list beside the map, or over time as a schedule.
 * All run a load's steps (assign a driver, record an arrival, duplicate) in
 * the same dialogs.
 */
export function DispatchBoard({
  organizationId,
  canCreateDeliveries,
  search,
  hasFilters,
  firstRun,
  ...handlers
}: DispatchBoardProps) {
  const {
    onCarrierChange,
    onClearAppliedFilters,
    onCustomerChange,
    onDayChange,
    onDriverChange,
    onOpenDelivery,
    onScheduleViewChange,
    onStatusChange,
  } = handlers;

  const queryClient = useQueryClient();

  const timeZone = useOrganizationTimeZone();
  const listQuery = useQuery(deliveriesQueries.list(organizationId, search));
  const rows = listQuery.data?.data ?? emptyDeliveries;

  // Needs attention reads as a queue under its reasons while it is in its
  // own order; any other ordering would scatter the headings.
  const grouped =
    search.status === "attention" &&
    (search.sort ?? defaultDeliverySort(search.status, search.day)) ===
      "urgency";

  const { mutate: setSnooze } = useSnoozeAttention(organizationId);

  const snoozeConfirm = useDialogState<PendingSnooze>();
  const askSnooze = snoozeConfirm.show;

  // Asks first; stable, since the table rebuilds its columns from this.
  const snooze = useCallback<RowSnooze>(
    (row, until) => askSnooze({ row, until }),
    [askSnooze]
  );

  function confirmSnooze({ row, until }: PendingSnooze) {
    const now = Date.now();
    let at: string | null = null;

    if (until === "hour") {
      at = snoozeForAnHour(now);
    } else if (until === "tomorrow") {
      at = snoozeUntilTomorrow(now, timeZone);
    }

    setSnooze({ deliveryId: row.id, until: at });
  }

  const quickActionDialog = useDialogState<ActiveQuickAction>();
  const showQuickAction = quickActionDialog.show;
  const duplicateDialog = useDialogState<DuplicateSource>();
  const showDuplicate = canCreateDeliveries ? duplicateDialog.show : undefined;

  // Stable while its inputs are: the table rebuilds its columns from this.
  const runAction = useCallback(
    (action: DeliveryQuickAction, row: DeliveryListItem) => {
      if (action === "add_stops") {
        onOpenDelivery(row.id);

        return;
      }

      showQuickAction({
        action,
        deliveryId: row.id,
        stopId: row.nextStop?.id ?? null,
      });
    },
    [onOpenDelivery, showQuickAction]
  );

  const layoutProps = {
    handlers,
    hasFilters,
    listQuery,
    onDuplicate: showDuplicate,
    onRunAction: runAction,
    organizationId,
    rows,
    search,
  };

  return (
    <>
      {search.layout === "schedule" ? (
        <DispatchSchedule
          activeFilters={
            <DeliveriesActiveFilters
              onCarrierChange={onCarrierChange}
              onClearFilters={onClearAppliedFilters}
              onCustomerChange={onCustomerChange}
              onDayChange={onDayChange}
              onDriverChange={onDriverChange}
              onStatusChange={onStatusChange}
              organizationId={organizationId}
              scope="schedule"
              search={search}
            />
          }
          from={search.from}
          narrowing={{
            customerId: search.customerId,
            rosterDriverId: search.rosterDriverId,
            search: search.search,
          }}
          onAssignDriver={(deliveryId) =>
            showQuickAction({
              action: "send_request",
              deliveryId,
              stopId: null,
            })
          }
          onOpenDelivery={onOpenDelivery}
          onViewChange={onScheduleViewChange}
          organizationId={organizationId}
          span={search.span ?? "week"}
        />
      ) : null}
      {search.layout === "map" ? <DispatchMapLayout {...layoutProps} /> : null}
      {search.layout === "schedule" || search.layout === "map" ? null : (
        <DispatchList
          {...layoutProps}
          firstRun={firstRun}
          grouped={grouped}
          snooze={snooze}
          onRowHover={(row) => {
            void queryClient.prefetchQuery(
              deliveriesQueries.detail(organizationId, row.id)
            );
          }}
        />
      )}

      <DuplicateDeliveryDialog
        onOpenChange={(open) => {
          if (!open) {
            duplicateDialog.hide();
          }
        }}
        onOpenChangeComplete={duplicateDialog.handleTransitionComplete}
        open={duplicateDialog.open}
        organizationId={organizationId}
        source={duplicateDialog.payload}
      />
      {snoozeConfirm.payload ? (
        <ConfirmDialog
          {...snoozeQuestion(snoozeConfirm.payload)}
          onConfirm={() => {
            if (snoozeConfirm.payload) {
              confirmSnooze(snoozeConfirm.payload);
            }
          }}
          onOpenChange={(open) => {
            if (!open) {
              snoozeConfirm.hide();
            }
          }}
          onOpenChangeComplete={snoozeConfirm.handleTransitionComplete}
          open={snoozeConfirm.open}
        />
      ) : null}
      {quickActionDialog.payload ? (
        <DeliveriesQuickActionDialog
          onClose={() => quickActionDialog.hide()}
          onClosed={() => quickActionDialog.handleTransitionComplete()}
          open={quickActionDialog.open}
          organizationId={organizationId}
          quickAction={quickActionDialog.payload}
        />
      ) : null}
    </>
  );
}
