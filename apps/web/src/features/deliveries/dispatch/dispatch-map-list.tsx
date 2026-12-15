import { Fragment, useMemo } from "react";

import { Lane } from "@/components/app/lane";
import { ListCardTabs } from "@/components/app/list-card";
import { ProgressTrack } from "@/components/app/progress-track";
import { StatusBadge, StatusDot } from "@/components/app/status-badge";
import type { TimeState } from "@/components/app/time-state";
import type { DataTableRowGroup } from "@/components/table/data-table";
import { DataTableError } from "@/components/table/data-table-error";
import { DataTablePagination } from "@/components/table/data-table-pagination";
import { useDataTable } from "@/components/table/use-data-table";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { useNow } from "@/hooks/use-now";
import { cn } from "@/lib/utils";

import type { DeliveryListItem } from "../deliveries.types";
import { AttentionReasonChip } from "../shared/attention-reason-chip";
import { deliveryStage, deliveryTimeState } from "../shared/delivery-stage";
import { formatWindowDuration } from "../shared/delivery-window-state";
import { deliveredOutcome } from "../shared/load-outcome";
import { loadStatus, loadStatusLabels } from "../shared/load-status";
import { DeliveriesEmptyState } from "../table/deliveries-empty-state";
import { DeliveriesActiveFilters } from "../table/deliveries-filters";
import { deliveryQuickActions } from "../table/deliveries-quick-actions";
import type { DispatchListProps } from "./dispatch-list";
import {
  driverName,
  driverReply,
  driverReplyLabels,
  nextStopTiming,
  placeLabel,
  upcomingStop,
} from "./dispatch-row";
import { DispatchRowMenu } from "./dispatch-row-menu";
import {
  boardTabCount,
  boardTabLabels,
  boardTabOf,
  mapBoardTabs,
} from "./dispatch-tabs";

/** A location older than this is quiet rather than live, as on the map. */
const QUIET_AFTER_MS = 15 * 60_000;

const timingClasses: Record<TimeState, string> = {
  "on-time": "text-foreground",
  "at-risk": "text-warning-text",
  late: "text-destructive-text",
};

type DispatchMapListProps = Pick<
  DispatchListProps,
  | "organizationId"
  | "search"
  | "hasFilters"
  | "rows"
  | "listQuery"
  | "handlers"
  | "onRunAction"
> & {
  /** The load pointed at on the map. */
  pointedId: string | null;
  onRowHover: (row: DeliveryListItem) => void;
  onPointLeave: () => void;
};

/**
 * The map layout's narrow list: the tabs a truck can be on, then one card
 * per load. Choosing a card marks its truck on the map and opens the load's
 * card over it; double-click or Enter opens the load.
 */
export function DispatchMapList({
  organizationId,
  search,
  hasFilters,
  rows,
  listQuery,
  pointedId,
  handlers,
  onRunAction,
  onRowHover,
  onPointLeave,
}: DispatchMapListProps) {
  const { data, isPending, isError, error, refetch } = listQuery;

  const {
    onOpenDelivery,
    onPeek,
    onStatusChange,
    onClearFilters,
    onClearAppliedFilters,
    onCarrierChange,
    onCustomerChange,
    onDriverChange,
    onDayChange,
  } = handlers;

  // Paging only; the cards draw the rows themselves.
  const columns = useMemo(() => [], []);

  const { table } = useDataTable({
    columns,
    data: rows,
    rowCount: data?.meta.total ?? 0,
  });

  return (
    <section
      aria-label="Loads"
      className="bg-card text-card-foreground shadow-card flex max-h-[32rem] min-h-0 flex-col overflow-clip rounded-2xl border lg:max-h-none"
    >
      <div className="shrink-0 [scrollbar-width:none] overflow-x-auto border-b px-5">
        <ListCardTabs
          items={mapBoardTabs.map((value) => ({
            count: boardTabCount(value, { meta: data?.meta, search }),
            label: boardTabLabels[value],
            value,
          }))}
          label="Load views"
          onValueChange={onStatusChange}
          value={
            mapBoardTabs.find((tab) => tab === boardTabOf(search.status)) ??
            null
          }
        />
      </div>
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
      <ScrollArea className="flex-1" onPointerLeave={onPointLeave}>
        <MapListBody
          error={error}
          hasFilters={hasFilters}
          isError={isError}
          isPending={isPending}
          onClearFilters={onClearFilters}
          onRetry={() => {
            void refetch();
          }}
          onShowOngoing={() => onStatusChange("ongoing")}
          status={search.status}
          total={data?.meta.total}
        >
          <ul className="divide-border-soft divide-y">
            {rows.map((row) => (
              <li key={row.id}>
                <MapListCard
                  highlighted={row.id === pointedId}
                  onAssign={() => onRunAction("send_request", row)}
                  onHover={() => onRowHover(row)}
                  onOpen={() => onOpenDelivery(row.id)}
                  onSelect={() => onPeek(row.id)}
                  row={row}
                  selected={row.id === search.peek}
                />
              </li>
            ))}
          </ul>
        </MapListBody>
      </ScrollArea>
      {data && data.meta.pageCount > 1 ? (
        <footer className="shrink-0 border-t px-4">
          <DataTablePagination
            renderResultCount={({ end, total }) => `Showing ${end} of ${total}`}
            table={table}
          />
        </footer>
      ) : null}
    </section>
  );
}

type DispatchCardListProps = Pick<
  DispatchListProps,
  | "search"
  | "hasFilters"
  | "rows"
  | "listQuery"
  | "handlers"
  | "onRunAction"
  | "onDuplicate"
  | "snooze"
> & {
  /** Needs attention and On track headers, as in the table. */
  rowGroup?: (row: DeliveryListItem) => DataTableRowGroup;
};

/**
 * The board's list on a phone: the same cards as the map layout, stacked,
 * under the table's group headers. A tap opens the load; there is no map
 * beside it to select into.
 */
export function DispatchCardList({
  search,
  hasFilters,
  rows,
  listQuery,
  handlers,
  onRunAction,
  onDuplicate,
  snooze,
  rowGroup,
}: DispatchCardListProps) {
  const { data, isPending, isError, error, refetch } = listQuery;
  const { onOpenDelivery, onStatusChange, onClearFilters } = handlers;

  return (
    <MapListBody
      error={error}
      hasFilters={hasFilters}
      isError={isError}
      isPending={isPending}
      onClearFilters={onClearFilters}
      onRetry={() => {
        void refetch();
      }}
      onShowOngoing={() => onStatusChange("ongoing")}
      status={search.status}
      total={data?.meta.total}
    >
      <ul className="divide-y">
        {rows.map((row, index) => {
          const group = rowGroup?.(row);
          const previous = index > 0 ? rows[index - 1] : undefined;

          const startsGroup =
            group !== undefined &&
            (previous === undefined || rowGroup?.(previous).id !== group.id);

          return (
            <Fragment key={row.id}>
              {startsGroup ? (
                <li className="bg-wash text-control flex flex-wrap items-center gap-x-1.5 gap-y-1 px-4 py-2.5 font-semibold">
                  {group.header}
                </li>
              ) : null}
              <li>
                <MapListCard
                  highlighted={false}
                  actions={
                    <DispatchRowMenu
                      row={row}
                      onAction={onRunAction}
                      onDuplicate={onDuplicate}
                      snooze={snooze}
                    />
                  }
                  onAssign={() => onRunAction("send_request", row)}
                  onOpen={() => onOpenDelivery(row.id)}
                  onSelect={() => onOpenDelivery(row.id)}
                  row={row}
                  selected={false}
                />
              </li>
            </Fragment>
          );
        })}
      </ul>
    </MapListBody>
  );
}

type MapListBodyProps = {
  children: React.ReactNode;
  isPending: boolean;
  isError: boolean;
  error: Error | null;
  onRetry: () => void;
  total: number | undefined;
  hasFilters: boolean;
  onClearFilters: () => void;
  onShowOngoing: () => void;
  status: DispatchListProps["search"]["status"];
};

function MapListBody({
  children,
  isPending,
  isError,
  error,
  onRetry,
  total,
  hasFilters,
  onClearFilters,
  onShowOngoing,
  status,
}: MapListBodyProps) {
  if (isPending) {
    return (
      <div className="grid gap-3 p-4">
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton className="h-24 w-full" key={index} />
        ))}
      </div>
    );
  }

  if (isError) {
    return (
      <div className="p-4">
        <DataTableError
          description="Check your connection and try loading the loads again."
          error={error}
          onRetry={onRetry}
          title="Couldn't load the list"
        />
      </div>
    );
  }

  if (total === 0) {
    return (
      <div className="flex justify-center px-4 py-12">
        <DeliveriesEmptyState
          hasFilters={hasFilters}
          onClearFilters={onClearFilters}
          onShowOngoing={onShowOngoing}
          status={status}
          total={total}
        />
      </div>
    );
  }

  return children;
}

type MapListCardProps = {
  actions?: React.ReactNode;
  row: DeliveryListItem;
  selected: boolean;
  highlighted: boolean;
  onSelect: () => void;
  onOpen: () => void;
  /** Prefetches the load; a phone has no hover. */
  onHover?: () => void;
  onAssign: () => void;
};

/** One load: number and state, lane, track and next stop, driver and signal. */
function MapListCard({
  actions,
  row,
  selected,
  highlighted,
  onSelect,
  onOpen,
  onHover,
  onAssign,
}: MapListCardProps) {
  const now = useNow(60_000);
  const stage = deliveryStage(row);
  const state = deliveryTimeState(row);
  const stop = upcomingStop(row);
  const name = driverName(row);
  const reply = driverReply(row);

  const canAssign =
    !name &&
    deliveryQuickActions(row).some(({ action }) => action === "send_request");

  return (
    // The card is a pointer target; its load link and the list's J/K and
    // Enter shortcuts are the keyboard route, as in the table.
    // oxlint-disable-next-line jsx-a11y/no-static-element-interactions jsx-a11y/click-events-have-key-events -- Keyboard selection is J/K on the list.
    <div
      aria-selected={selected || undefined}
      className={cn(
        "grid cursor-pointer grid-cols-1 gap-2 border-l-2 border-transparent px-4 py-3 group-data-[density=compact]/cards:gap-1 group-data-[density=compact]/cards:py-2",
        selected && "border-info bg-selected",
        !selected && highlighted && "bg-muted"
      )}
      onClick={(event) => {
        if (
          !(event.target instanceof Element) ||
          !event.currentTarget.contains(event.target) ||
          event.target.closest("button, a")
        ) {
          return;
        }

        onSelect();
      }}
      onDoubleClick={(event) => {
        if (
          event.target instanceof Element &&
          event.currentTarget.contains(event.target) &&
          !event.target.closest("button, a")
        ) {
          onOpen();
        }
      }}
      onPointerEnter={onHover}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-muted-foreground text-meta truncate">
          <button
            type="button"
            className="text-foreground cursor-pointer font-mono font-medium hover:underline focus-visible:underline"
            onClick={onSelect}
            onDoubleClick={onOpen}
            aria-label={`${actions ? "Open" : "Select"} ${row.loadNumber}`}
          >
            {row.loadNumber}
          </button>{" "}
          {row.customer.name}
        </p>
        <RowBadge row={row} state={state} />
      </div>
      <Lane
        destination={placeLabel(row.destination) ?? "—"}
        layout="inline"
        origin={placeLabel(row.origin) ?? "—"}
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        {stage ? (
          <span className="flex items-center gap-2.5">
            <ProgressTrack
              className="max-sm:hidden"
              stage={stage}
              state={state}
            />
            <span className="text-muted-foreground text-meta">
              {loadStatusLabels[loadStatus(row)]}
            </span>
          </span>
        ) : (
          <span />
        )}
        {stop ? (
          <span className={cn("text-meta font-semibold", timingClasses[state])}>
            {nextStopTiming(stop, now)}
          </span>
        ) : null}
      </div>
      <div className="text-meta flex items-center justify-between gap-2">
        {name ? (
          <span className="truncate">
            {name}
            {reply ? (
              <span
                className={
                  reply === "expired"
                    ? "text-destructive-text"
                    : "text-muted-foreground"
                }
              >
                {" · "}
                {driverReplyLabels[reply]}
              </span>
            ) : null}
            {!reply && row.truckNumber ? (
              <span className="text-muted-foreground">
                {" "}
                TRK <span className="font-mono">{row.truckNumber}</span>
              </span>
            ) : null}
          </span>
        ) : (
          <AssignDriver canAssign={canAssign} onAssign={onAssign} />
        )}
        <div className="flex shrink-0 items-center gap-2">
          <SignalLabel now={now} tracking={row.tracking} />
          {actions}
        </div>
      </div>
    </div>
  );
}

type AssignDriverProps = { canAssign: boolean; onAssign: () => void };

function AssignDriver({ canAssign, onAssign }: AssignDriverProps) {
  if (!canAssign) {
    return <span className="text-subtle-foreground">No driver</span>;
  }

  return (
    <button
      className="text-primary-text -my-3 min-h-11 font-medium underline-offset-4 hover:underline focus-visible:underline md:my-0 md:min-h-0"
      onClick={onAssign}
      type="button"
    >
      Assign driver
    </button>
  );
}

type RowBadgeProps = { row: DeliveryListItem; state: TimeState };

/**
 * The load's standing in a word: how late it is, else the first thing that
 * needs attention, else on time. A closed load says how it ended, and one
 * without a driver that it has none.
 */
function RowBadge({ row, state }: RowBadgeProps) {
  if (row.status === "completed") {
    return (
      <Badge variant="secondary">{deliveredOutcome(row.finalStop).label}</Badge>
    );
  }

  if (row.status === "cancelled") {
    return <Badge variant="secondary">{loadStatusLabels.cancelled}</Badge>;
  }

  const late = row.attentionReasons.find(({ kind }) => kind === "late");

  if (late && "minutesLate" in late) {
    // The next-stop line already shows the delay and updates every minute.
    if (upcomingStop(row)) {
      return null;
    }

    return (
      <StatusBadge tone="late">
        Late {formatWindowDuration(late.minutesLate * 60_000, "floor")}
      </StatusBadge>
    );
  }

  // Driver assignment and timing have their own lines on the card.
  const reason = row.attentionReasons.find(({ kind }) => kind !== "no_driver");

  // Quiet tracking or an unread message is not "on time": say what it is.
  if (reason) {
    return <AttentionReasonChip delivery={row} reason={reason} />;
  }

  // Not yet moving: the track under it says it has no driver.
  if (row.status !== "active" || row.attentionReasons.length > 0) {
    return null;
  }

  return <StatusBadge tone={state}>On time</StatusBadge>;
}

type SignalLabelProps = {
  tracking: DeliveryListItem["tracking"];
  now: number | null;
};

/** Whether the truck is reporting: live, quiet, or no location yet. */
function SignalLabel({ tracking, now }: SignalLabelProps) {
  if (now === null) {
    return null;
  }

  const lastAt = tracking?.lastLocationAt
    ? Date.parse(tracking.lastLocationAt)
    : null;

  if (lastAt === null) {
    return (
      <span className="text-muted-foreground inline-flex shrink-0 items-center gap-1.5">
        <StatusDot tone="off" />
        No location
      </span>
    );
  }

  const live = now - lastAt <= QUIET_AFTER_MS;

  return (
    <span className="text-muted-foreground inline-flex shrink-0 items-center gap-1.5">
      <StatusDot tone={live ? "on-time" : "at-risk"} />
      {live ? "Live" : "Quiet"}
    </span>
  );
}
