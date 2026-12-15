import { Link } from "@tanstack/react-router";
import type { ColumnDef } from "@tanstack/react-table";

import { Lane } from "@/components/app/lane";
import { OrganizationDateTime } from "@/components/app/organization-time";
import { Skeleton } from "@/components/ui/skeleton";
import { useOrganizationTimeZone } from "@/features/organizations/use-organization-time-zone";
import { useNow } from "@/hooks/use-now";
import { formatMoney } from "@/lib/money";
import { formatTimeZoneName } from "@/lib/time-zone-name";

import type { DeliveryListItem } from "../deliveries.types";
import {
  nextStopTiming,
  placeLabel,
  upcomingStop,
} from "../dispatch/dispatch-row";
import { formatCompactStopAppointmentWindow } from "./delivery-appointment-format";
import { DeliveryStatusLabel } from "./delivery-status-glyph";

type RelatedLoadsColumnsOptions = {
  /** Off on a customer's own page, where every load is theirs. */
  showCustomer: boolean;
};

/**
 * A driver's, customer's or carrier's loads in a card on their page: the
 * load, its lane, the next stop or when it last moved, its status and rate.
 * The load number opens the load.
 */
export function relatedLoadsColumns({
  showCustomer,
}: RelatedLoadsColumnsOptions): ColumnDef<DeliveryListItem>[] {
  const columns: ColumnDef<DeliveryListItem>[] = [
    {
      id: "load",
      header: "Load",
      meta: {
        className: "w-[max(7rem,13cqw)]",
        skeleton: <Skeleton className="h-4 w-20" />,
      },
      cell: ({ row }) => (
        <Link
          className="text-control font-mono font-medium underline-offset-4 hover:underline"
          params={{ id: row.original.id }}
          to="/deliveries/$id"
        >
          {row.original.loadNumber}
        </Link>
      ),
    },
    {
      id: "lane",
      header: "Lane",
      meta: { className: "w-auto" },
      cell: ({ row }) => <LaneCell delivery={row.original} />,
    },
  ];

  if (showCustomer) {
    columns.push({
      id: "customer",
      header: "Customer",
      meta: {
        className: "hidden w-[max(11rem,19cqw)] truncate @3xl:table-cell",
      },
      cell: ({ row }) => row.original.customer.name,
    });
  }

  columns.push(
    {
      id: "when",
      // The zone is named once here, not on every row.
      header: () => <WhenHeader />,
      meta: {
        className: "hidden w-[max(12rem,20cqw)] truncate @2xl:table-cell",
      },
      cell: ({ row }) => <WhenCell delivery={row.original} />,
    },
    {
      id: "status",
      header: "Status",
      // "Awaiting driver", the longest status, and no more.
      meta: { className: "w-[max(8.5rem,14cqw)]" },
      cell: ({ row }) => <DeliveryStatusLabel status={row.original.status} />,
    },
    {
      id: "rate",
      header: () => <span className="block text-right">Rate</span>,
      meta: {
        className:
          "hidden w-[max(6rem,12cqw)] text-right font-money @xl:table-cell",
      },
      cell: ({ row }) =>
        row.original.rateCents === null ? (
          <span className="text-subtle-foreground">—</span>
        ) : (
          formatMoney(row.original.rateCents, "USD")
        ),
    }
  );

  return columns;
}

/** "When · Central Time": the zone every time in the column is read in. */
function WhenHeader() {
  const timeZone = useOrganizationTimeZone();

  return (
    <>
      When{" "}
      <span className="font-normal normal-case">
        · {formatTimeZoneName(timeZone)}
      </span>
    </>
  );
}

type DeliveryCellProps = { delivery: DeliveryListItem };

function LaneCell({ delivery }: DeliveryCellProps) {
  const origin = placeLabel(delivery.origin);
  const destination = placeLabel(delivery.destination);

  if (!origin || !destination) {
    return <span className="text-muted-foreground">No stops yet</span>;
  }

  // Stacked, so each end has the column's whole width to itself.
  return <Lane destination={destination} origin={origin} />;
}

/** The open load's next stop and when it is due, or when it last changed. */
function WhenCell({ delivery }: DeliveryCellProps) {
  const now = useNow(60_000);
  const stop = upcomingStop(delivery);

  if (!stop) {
    return (
      <span className="text-foreground/90">
        <OrganizationDateTime value={delivery.updatedAt} zone={false} />
      </span>
    );
  }

  // Before the client clock is known, the window stands in for "in 2 h".
  return (
    <span className="text-foreground/90">
      {now === null
        ? formatCompactStopAppointmentWindow(stop)
        : nextStopTiming(stop, now)}
    </span>
  );
}
