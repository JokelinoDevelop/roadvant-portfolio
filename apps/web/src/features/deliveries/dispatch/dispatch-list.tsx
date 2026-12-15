import type { UseQueryResult } from "@tanstack/react-query";
import { useMemo } from "react";

import { ListCard, ListCardTabs } from "@/components/app/list-card";
import { StatusDot } from "@/components/app/status-badge";
import { DataTable } from "@/components/table/data-table";
import type { DataTableRowGroup } from "@/components/table/data-table";
import { DataTableError } from "@/components/table/data-table-error";
import { DataTablePagination } from "@/components/table/data-table-pagination";
import { useDataTable } from "@/components/table/use-data-table";
import { Button } from "@/components/ui/button";
import { useIsMobileOnceKnown } from "@/hooks/use-mobile";

import type { DeliveryListItem, DeliveryListPage } from "../deliveries.types";
import type { ResolvedDeliveryListSearch } from "../shared/delivery-list-search";
import { defaultDeliverySort } from "../shared/delivery-list-sort";
import { DeliveriesDisplayMenu } from "../table/deliveries-display-menu";
import { DeliveriesEmptyState } from "../table/deliveries-empty-state";
import { DeliveriesActiveFilters } from "../table/deliveries-filters";
import type { DeliveryQuickAction } from "../table/deliveries-quick-actions";
import { deliveriesResultCount } from "../table/deliveries-result-count";
import { attentionGroupLabels, attentionGroupOf } from "./attention-groups";
import type { AttentionGroup } from "./attention-groups";
import type { DispatchBoardHandlers } from "./dispatch-board";
import { dispatchColumns } from "./dispatch-columns";
import { DispatchFirstRun } from "./dispatch-first-run";
import { DispatchCardList } from "./dispatch-map-list";
import type { RowSnooze } from "./dispatch-row-menu";
import {
  boardTabCount,
  boardTabLabels,
  boardTabOf,
  boardTabs,
} from "./dispatch-tabs";

export type DispatchListProps = {
  organizationId: string;
  search: ResolvedDeliveryListSearch;
  hasFilters: boolean;
  /** The page's rows, in the API's order. */
  rows: DeliveryListItem[];
  listQuery: UseQueryResult<DeliveryListPage>;
  /** Needs attention in its own order: each reason gets a heading. */
  grouped: boolean;
  /** Sets a load aside in Needs attention, or brings it back. */
  snooze: RowSnooze;
  handlers: DispatchBoardHandlers;
  onRunAction: (action: DeliveryQuickAction, row: DeliveryListItem) => void;
  onDuplicate?: (row: DeliveryListItem) => void;
  /** Pointer on a row: warms the load's page before it is opened. */
  onRowHover: (row: DeliveryListItem) => void;
  /** No load has ever been booked: say how to start instead of a table. */
  firstRun: boolean;
};

/**
 * The board as a list: its tabs with their counts, the applied filters, and
 * the loads in a card that scrolls inside the window. Needs attention is a
 * queue under its reasons, most urgent first. A row opens its load.
 */
export function DispatchList({
  organizationId,
  search,
  hasFilters,
  rows,
  listQuery,
  grouped,
  snooze,
  handlers,
  onRunAction,
  onDuplicate,
  onRowHover,
  firstRun,
}: DispatchListProps) {
  const { data, isPending, isError, error, refetch } = listQuery;
  // Cards on a phone, the table wider; both, CSS choosing, until it is known.
  const isPhone = useIsMobileOnceKnown();

  const {
    onOpenDelivery,
    onStatusChange,
    onCarrierChange,
    onCustomerChange,
    onClearFilters,
    onClearAppliedFilters,
    onSortChange,
    onDriverChange,
    onDayChange,
  } = handlers;

  const tab = boardTabOf(search.status);

  const columns = useMemo(
    () =>
      dispatchColumns({
        onAction: onRunAction,
        onDuplicate,
        organizationId,
        search,
        snooze,
        tab,
      }),
    [onDuplicate, onRunAction, organizationId, search, snooze, tab]
  );

  const { density, table } = useDataTable({
    preferenceKey: "dispatch",
    columns,
    data: rows,
    rowCount: data?.meta.total ?? 0,
  });

  // Counts are of the rows shown, so they are named only when that is all.
  const rowGroup = grouped
    ? groupRows(rows, data !== undefined && data.meta.total === rows.length)
    : undefined;

  const defaultSort = defaultDeliverySort(search.status, search.day);
  // A page past the last one still needs its pager to get back.
  const empty = data?.meta.total === 0;

  const header = (
    <>
      <div className="min-w-0 [scrollbar-width:none] overflow-x-auto">
        <DispatchTabs
          meta={data?.meta}
          onValueChange={onStatusChange}
          search={search}
        />
      </div>
      <div className="ml-auto flex shrink-0 items-center">
        {tab === "attention" ? (
          <SnoozedSwitch
            count={data?.meta.snoozedCount ?? 0}
            onValueChange={onStatusChange}
            showing={search.status === "snoozed"}
          />
        ) : null}
        <DeliveriesDisplayMenu
          density={density}
          allowAppointment={tab !== "history" && tab !== "closeout"}
          defaultValue={defaultSort}
          onValueChange={onSortChange}
          value={search.sort ?? defaultSort}
        />
      </div>
    </>
  );

  if (firstRun) {
    return (
      <ListCard aria-label="Loads" header={header}>
        <DispatchFirstRun organizationId={organizationId} />
      </ListCard>
    );
  }

  if (isError) {
    return (
      <ListCard aria-label="Loads" header={header}>
        <div className="p-4">
          <DataTableError
            description="Check your connection and try loading the loads again."
            error={error}
            onRetry={() => {
              void refetch();
            }}
            title="Couldn't load the list"
          />
        </div>
      </ListCard>
    );
  }

  return (
    <ListCard
      aria-label="Loads"
      footer={
        empty ? null : (
          <DataTablePagination
            renderResultCount={deliveriesResultCount}
            table={table}
          />
        )
      }
      header={header}
      subheader={
        <DeliveriesActiveFilters
          onCarrierChange={onCarrierChange}
          onClearFilters={onClearAppliedFilters}
          onCustomerChange={onCustomerChange}
          onDayChange={onDayChange}
          onDriverChange={onDriverChange}
          onStatusChange={onStatusChange}
          organizationId={organizationId}
          search={search}
          today={data?.meta.today}
        />
      }
    >
      {isPhone === false ? null : (
        <div className="group/cards md:hidden" data-density={density.value}>
          <DispatchCardList
            handlers={handlers}
            hasFilters={hasFilters}
            listQuery={listQuery}
            onDuplicate={onDuplicate}
            snooze={snooze}
            onRunAction={onRunAction}
            rowGroup={rowGroup}
            rows={rows}
            search={search}
          />
        </div>
      )}
      {isPhone === true ? null : (
        <div className="@container/loads min-w-0 overflow-x-clip max-md:hidden">
          <DataTable
            density={density.value}
            emptyMessage={
              <DeliveriesEmptyState
                hasFilters={hasFilters}
                onClearFilters={onClearFilters}
                onShowOngoing={() => onStatusChange("ongoing")}
                status={search.status}
                total={data?.meta.total}
              />
            }
            loading={isPending}
            // The number links to the page for keyboards; the row is a larger target.
            onRowClick={(row) => onOpenDelivery(row.id)}
            onRowHover={onRowHover}
            rowGroup={rowGroup}
            stale={listQuery.isPlaceholderData}
            stickyHeader
            table={table}
            tableClassName="min-w-0"
          />
        </div>
      )}
    </ListCard>
  );
}

type DispatchTabsProps = {
  search: ResolvedDeliveryListSearch;
  meta: DeliveryListPage["meta"] | undefined;
  onValueChange: (view: ResolvedDeliveryListSearch["status"]) => void;
};

/** The board's tabs, each with the number of loads it lists. */
function DispatchTabs({ search, meta, onValueChange }: DispatchTabsProps) {
  return (
    <ListCardTabs
      items={boardTabs.map((value) => ({
        count: boardTabCount(value, { meta, search }),
        label: boardTabLabels[value],
        value,
      }))}
      label="Load views"
      // Navigates on every click, so pressing the open tab drops a filter that narrows it.
      onValueChange={onValueChange}
      value={boardTabOf(search.status)}
    />
  );
}

const groupTones: Record<AttentionGroup, "late" | "at-risk"> = {
  late: "late",
  messages: "at-risk",
  no_driver: "late",
  not_reporting: "at-risk",
  running_late: "at-risk",
  stop_times: "at-risk",
};

/**
 * Splits Needs attention by reason, most urgent first: a load is listed
 * once, under its most urgent reason. The API orders the queue the same
 * way, so each heading falls where the rows change.
 */
function groupRows(
  rows: DeliveryListItem[],
  showCounts: boolean
): (row: DeliveryListItem) => DataTableRowGroup {
  const counts = new Map<AttentionGroup, number>();

  for (const row of rows) {
    const group = attentionGroupOf(row);

    if (group) {
      counts.set(group, (counts.get(group) ?? 0) + 1);
    }
  }

  return (row) => {
    const group = attentionGroupOf(row);

    if (!group) {
      return { header: "Other", id: "other" };
    }

    return {
      header: (
        <>
          <StatusDot tone={groupTones[group]} />
          {attentionGroupLabels[group]}
          {showCounts ? (
            <>
              {" "}
              <span className="text-muted-foreground font-normal tabular-nums">
                {counts.get(group)}
              </span>
            </>
          ) : null}
        </>
      ),
      id: group,
    };
  };
}

type SnoozedSwitchProps = {
  /** Loads set aside for now. */
  count: number;
  /** Whether the list shows them instead of the queue. */
  showing: boolean;
  onValueChange: (view: ResolvedDeliveryListSearch["status"]) => void;
};

/**
 * The way to the loads set aside, and back: "3 snoozed" beside the queue,
 * "Back to the queue" while they are listed. Nothing snoozed, no link.
 */
function SnoozedSwitch({ count, showing, onValueChange }: SnoozedSwitchProps) {
  if (showing) {
    return (
      <Button
        onClick={() => onValueChange("attention")}
        size="sm"
        variant="ghost"
      >
        Back to the queue
      </Button>
    );
  }

  if (count === 0) {
    return null;
  }

  return (
    <Button onClick={() => onValueChange("snoozed")} size="sm" variant="ghost">
      {count} snoozed
    </Button>
  );
}
