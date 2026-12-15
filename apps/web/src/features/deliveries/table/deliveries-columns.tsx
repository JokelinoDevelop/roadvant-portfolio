import type { ColumnDef } from "@tanstack/react-table";

import { Skeleton } from "@/components/ui/skeleton";

import type { DeliveryListItem } from "../deliveries.types";
import { AttentionReasonChip } from "../shared/attention-reason-chip";
import type { DeliveryListSearch } from "../shared/delivery-list-search";
import {
  CarrierCell,
  DriverCell,
  LaneCell,
  LoadCell,
  NextStopCell,
  StatusCell,
} from "./deliveries-cells";
import type { DeliveryQuickAction } from "./deliveries-quick-actions";
import { DeliveriesRowActions } from "./deliveries-row-actions";
import { DeliveriesUpdatedAt } from "./deliveries-updated-at";
import { DeliveriesWindowCell } from "./deliveries-window-cell";

type DeliveriesColumnsOptions = {
  search: DeliveryListSearch;
  /** The active organization, which keys the unread message counts. */
  organizationId: string;
  /** In Needs attention the last column explains why instead of when. */
  showReasons: boolean;
  onAction: (action: DeliveryQuickAction, row: DeliveryListItem) => void;
  onOpen: (row: DeliveryListItem) => void;
  /** Absent when the role may not create deliveries. */
  onDuplicate?: (row: DeliveryListItem) => void;
  /** False where every row is the same customer's, e.g. on its own page. */
  showCustomer: boolean;
  /**
   * How a container narrower than the columns copes: "scroll" keeps every
   * column behind a minimum table width (the deliveries list); "collapse"
   * drops Driver, then Window, so a table embedded in a page never scrolls
   * sideways.
   */
  narrow: "scroll" | "collapse";
};

const twoLineSkeleton = (
  <div className="space-y-1.5">
    <Skeleton className="h-3.5 w-28" />
    <Skeleton className="h-3 w-20" />
  </div>
);

/*
 * Column budget. The table is `table-fixed`, so fixed widths must fit the
 * container or a column collapses and headers overlap. Widths per container
 * size (the list pane, not the viewport):
 * - under 64rem: Load, Lane, Status glyph, Driver, Window, Updated/Why (≤ 48rem);
 * - @5xl (64rem): wider cells and the status label (≤ 61rem);
 * - @6xl (72rem): Carrier joins (≤ 70rem);
 * - @7xl (80rem): Next stop joins and absorbs the rest.
 * With `narrow: "collapse"` the narrowest table is Load, Lane and Status, Lane
 * taking what is left; Updated joins at @md (28rem, ≤ 26rem), Window at @2xl
 * (42rem, ≤ 38rem) and Driver at @3xl (48rem, ≤ 47rem).
 * Every header and cell truncates, so a squeezed column never overlaps its neighbour.
 */
export const deliveriesColumns = ({
  search,
  organizationId,
  showReasons,
  onAction,
  onOpen,
  onDuplicate,
  showCustomer,
  narrow,
}: DeliveriesColumnsOptions): ColumnDef<DeliveryListItem>[] => [
  {
    cell: ({ row }) => (
      <LoadCell
        organizationId={organizationId}
        row={row.original}
        search={search}
      />
    ),
    header: "Load",
    id: "Load",
    meta: {
      className: "w-32 truncate",
      skeleton: <Skeleton className="h-3.5 w-20" />,
    },
  },
  {
    cell: ({ row }) => (
      <LaneCell row={row.original} showCustomer={showCustomer} />
    ),
    header: "Lane",
    id: "Lane",
    meta: {
      // Unsized while collapsed, so it takes whatever the other columns leave.
      className:
        narrow === "collapse"
          ? "truncate @md:w-36 @5xl:w-40"
          : "w-36 truncate @5xl:w-40",
      skeleton: twoLineSkeleton,
    },
  },
  {
    cell: ({ row }) => <StatusCell row={row.original} />,
    header: "Status",
    id: "Status",
    meta: {
      className:
        narrow === "collapse"
          ? "w-16 truncate @md:w-20 @5xl:w-36"
          : "w-20 truncate @5xl:w-36",
      skeleton: <Skeleton className="h-3.5 w-12 @5xl:w-24" />,
    },
  },
  {
    cell: ({ row }) => <DriverCell row={row.original} />,
    header: "Driver",
    id: "Driver",
    meta: {
      className:
        narrow === "collapse"
          ? "hidden truncate @3xl:table-cell @3xl:w-36 @5xl:w-40"
          : "w-36 truncate @5xl:w-40",
      skeleton: twoLineSkeleton,
    },
  },
  {
    cell: ({ row }) => <CarrierCell row={row.original} />,
    header: "Carrier",
    id: "Carrier",
    // Assignment matters less than timing on narrow tables; the preview shows it.
    meta: {
      className: "hidden truncate @6xl:table-cell @6xl:w-36",
      skeleton: twoLineSkeleton,
    },
  },
  {
    cell: ({ row }) => <NextStopCell stop={upcomingStop(row.original)} />,
    header: "Next stop",
    id: "Next stop",
    // The window column already carries timing; the stop name returns once
    // the table is wide enough, taking whatever width is left.
    meta: {
      className: "hidden w-full truncate @7xl:table-cell",
      skeleton: <Skeleton className="h-3.5 w-40" />,
    },
  },
  {
    cell: ({ row }) => {
      const stop = upcomingStop(row.original);

      return stop ? (
        <DeliveriesWindowCell
          eta={row.original.tracking?.eta}
          offRouteMinutes={row.original.tracking?.offRouteMinutes}
          stoppedMinutes={row.original.tracking?.stoppedEnRoute?.minutes}
          stop={stop}
        />
      ) : (
        <span className="text-subtle-foreground">—</span>
      );
    },
    header: "Window · stop-local",
    id: "Window",
    meta: {
      // In Needs attention the reason chips carry the timing on narrow tables.
      className: windowColumnClassName(showReasons, narrow),
      skeleton: twoLineSkeleton,
    },
  },
  showReasons
    ? {
        cell: ({ row }) => (
          <>
            <div className="flex min-w-0 flex-wrap gap-1">
              {row.original.attentionReasons.map((reason) => (
                <AttentionReasonChip
                  delivery={row.original}
                  key={reason.kind}
                  reason={reason}
                />
              ))}
            </div>
            <DeliveriesRowActions
              onAction={onAction}
              onDuplicate={onDuplicate}
              onOpen={onOpen}
              row={row.original}
            />
          </>
        ),
        header: "Why",
        id: "Why",
        meta: {
          // The row's hover actions are positioned against the row.
          className: "w-44",
          skeleton: <Skeleton className="h-4.5 w-28" />,
        },
      }
    : {
        cell: ({ row }) => (
          <>
            <DeliveriesUpdatedAt value={row.original.updatedAt} />
            <DeliveriesRowActions
              onAction={onAction}
              onDuplicate={onDuplicate}
              onOpen={onOpen}
              row={row.original}
            />
          </>
        ),
        header: "Updated",
        id: "Updated",
        meta: {
          // The row's hover actions live here; collapsed, the load link opens it.
          className:
            narrow === "collapse" ? "hidden @md:table-cell @md:w-16" : "w-16",
          skeleton: <Skeleton className="h-3.5 w-8" />,
        },
      },
];

function windowColumnClassName(
  showReasons: boolean,
  narrow: DeliveriesColumnsOptions["narrow"]
) {
  if (showReasons) {
    return "hidden truncate @5xl:table-cell @5xl:w-52";
  }

  return narrow === "collapse"
    ? "hidden truncate @2xl:table-cell @2xl:w-48 @5xl:w-52"
    : "w-48 truncate @5xl:w-52";
}

/** A closed delivery's leftover stop is not upcoming. */
function upcomingStop(row: DeliveryListItem): DeliveryListItem["nextStop"] {
  return row.status === "completed" || row.status === "cancelled"
    ? null
    : row.nextStop;
}
