import type { ColumnDef } from "@tanstack/react-table";

import { Skeleton } from "@/components/ui/skeleton";

import type { DeliveryListItem } from "../deliveries.types";
import type { DeliveryListSearch } from "../shared/delivery-list-search";
import type { DeliveryQuickAction } from "../table/deliveries-quick-actions";
import {
  DispatchCloseOutCell,
  DispatchDriverCell,
  DispatchLaneCell,
  DispatchLoadCell,
  DispatchNextActionCell,
  DispatchNextStopCell,
  DispatchOutcomeCell,
  DispatchProgressCell,
  DispatchUpdatedCell,
} from "./dispatch-cells";
import type { RowSnooze } from "./dispatch-row-menu";
import { DispatchRowMenu } from "./dispatch-row-menu";
import type { BoardTab } from "./dispatch-tabs";

type DispatchColumnsOptions = {
  /** The open tab: closed loads show other columns. */
  tab: BoardTab | null;
  search: DeliveryListSearch;
  organizationId: string;
  onAction: (action: DeliveryQuickAction, row: DeliveryListItem) => void;
  /** Absent when the role may not create deliveries. */
  onDuplicate?: (row: DeliveryListItem) => void;
  /** Sets a load aside in Needs attention; absent off the open loads. */
  snooze?: RowSnooze;
};

type DispatchColumn = ColumnDef<DeliveryListItem>;

const twoLineSkeleton = (
  <div className="space-y-1.5">
    <Skeleton className="h-3.5 w-24" />
    <Skeleton className="h-3 w-16" />
  </div>
);

/*
 * Column budget: Load, Lane, Progress, Driver and the actions are fixed and
 * the one column in between takes what is left, so a wide window gives its
 * room to the next stop and why a load needs attention. Load and Lane widen
 * with the card so a customer and a town are not cut short; a card too
 * narrow for everything drops the progress track, then stacks the actions.
 */
export function dispatchColumns({
  tab,
  search,
  organizationId,
  onAction,
  onDuplicate,
  snooze,
}: DispatchColumnsOptions): DispatchColumn[] {
  const load: DispatchColumn = {
    cell: ({ row }) => (
      <DispatchLoadCell
        organizationId={organizationId}
        row={row.original}
        search={search}
      />
    ),
    header: "Load",
    id: "Load",
    meta: {
      className:
        "w-36 first:pl-3 @5xl/loads:w-44 @5xl/loads:first:pl-5 @[90rem]/loads:w-56",
      skeleton: twoLineSkeleton,
    },
  };

  const lane: DispatchColumn = {
    cell: ({ row }) => <DispatchLaneCell row={row.original} />,
    header: "Lane",
    id: "Lane",
    meta: {
      className: "w-36 @5xl/loads:w-48 @[90rem]/loads:w-64",
      skeleton: twoLineSkeleton,
    },
  };

  const progress: DispatchColumn = {
    cell: ({ row }) =>
      tab === "history" ? (
        <DispatchOutcomeCell row={row.original} />
      ) : (
        <DispatchProgressCell row={row.original} />
      ),
    header: tab === "history" ? "Outcome" : "Status",
    id: "Status",
    meta: {
      className: "w-36 @max-[74rem]/loads:hidden",
      skeleton: <Skeleton className="h-3 w-28" />,
    },
  };

  const driver: DispatchColumn = {
    cell: ({ row }) => (
      <DispatchDriverCell organizationId={organizationId} row={row.original} />
    ),
    header: "Driver",
    id: "Driver",
    meta: {
      className: "w-36 @5xl/loads:w-48 @[80rem]/loads:w-52 @[90rem]/loads:w-64",
      skeleton: twoLineSkeleton,
    },
  };

  const actions: DispatchColumn = {
    cell: ({ row }) => (
      <div className="flex flex-wrap items-center justify-end gap-1">
        {/* History is a record: what is still open on a load is in To close out. */}
        {tab === "history" ? null : (
          <DispatchNextActionCell
            onAction={onAction}
            organizationId={organizationId}
            row={row.original}
            search={search}
          />
        )}
        <DispatchRowMenu
          onAction={onAction}
          onDuplicate={onDuplicate}
          row={row.original}
          snooze={snooze}
        />
      </div>
    ),
    header: () => <span className="sr-only">Actions</span>,
    id: "Actions",
    meta: {
      // A closed load has no step left: room for More alone.
      className:
        tab === "history"
          ? "w-24"
          : "w-40 last:pr-2 @5xl/loads:w-[14.5rem] @5xl/loads:last:pr-5",
    },
  };

  if (tab === "closeout") {
    return [
      load,
      lane,
      {
        cell: ({ row }) => <DispatchCloseOutCell row={row.original} />,
        header: "Still to do",
        id: "Still to do",
        meta: { className: "w-auto", skeleton: twoLineSkeleton },
      },
      driver,
      actions,
    ];
  }

  if (tab === "history") {
    return [
      load,
      lane,
      progress,
      {
        cell: ({ row }) => <DispatchUpdatedCell row={row.original} />,
        header: "Last updated",
        id: "Last updated",
        meta: {
          className: "w-auto",
          skeleton: <Skeleton className="h-4 w-20" />,
        },
      },
      driver,
      actions,
    ];
  }

  return [
    load,
    lane,
    progress,
    {
      cell: ({ row }) => <DispatchNextStopCell row={row.original} />,
      header: "Next stop",
      id: "Next stop",
      meta: { className: "w-auto", skeleton: twoLineSkeleton },
    },
    driver,
    actions,
  ];
}
