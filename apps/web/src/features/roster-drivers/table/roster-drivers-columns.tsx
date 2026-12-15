import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import type { ColumnDef } from "@tanstack/react-table";

import { OrganizationRelativeTime } from "@/components/app/organization-time";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Skeleton } from "@/components/ui/skeleton";
import { OnTimeCell } from "@/features/analytics/tables/analytics-cells";
import { useActiveOrganization } from "@/features/organizations/organization-picker/use-active-organization";
import { getInitials } from "@/utils/get-initials";

import { rosterDriversQueries } from "../roster-drivers.queries";
import type { RosterDriverListItem } from "../roster-drivers.types";
import { RosterDriverStatusChip } from "../shared/roster-driver-availability";
import { rosterDriverLocation } from "../shared/roster-driver-location";

const unset = <span className="text-subtle-foreground">—</span>;

const twoLineSkeleton = (
  <div className="grid gap-1.5">
    <Skeleton className="h-4 w-28" />
    <Skeleton className="h-3 w-20" />
  </div>
);

export const rosterDriversColumns: ColumnDef<RosterDriverListItem>[] = [
  {
    accessorKey: "name",
    header: "Driver",
    // The row is the driver: its name is not a property to hide.
    enableHiding: false,
    meta: {
      className: "w-auto",
      skeleton: (
        <div className="flex items-center gap-3">
          <Skeleton className="size-7" />
          {twoLineSkeleton}
        </div>
      ),
    },
    cell: ({ row }) => (
      <div className="flex min-w-0 items-center gap-3">
        {/* The roster name, never the email: a driver who has not signed in
            yet still has the name the dispatcher gave them. */}
        <Avatar>
          <AvatarFallback>{getInitials(row.original.name)}</AvatarFallback>
        </Avatar>
        <div className="grid min-w-0 gap-px">
          <Link
            className="truncate font-medium underline-offset-4 hover:underline focus-visible:underline"
            params={{ rosterDriverId: row.original.id }}
            to="/drivers/$rosterDriverId"
          >
            {row.original.name}
          </Link>
          <span className="text-muted-foreground text-meta truncate">
            {row.original.phone ?? row.original.email}
          </span>
        </div>
      </div>
    ),
  },
  {
    id: "status",
    header: "Status",
    meta: {
      className: "w-[max(10rem,12cqw)] max-md:w-32",
      skeleton: <Skeleton className="h-5 w-20" />,
    },
    cell: ({ row }) => (
      <RosterDriverStatusChip
        archived={row.original.archivedAt !== null}
        availability={row.original.availability}
      />
    ),
  },
  {
    id: "rightNow",
    header: "Right now",
    meta: {
      hideOnPhone: true,
      className: "w-[max(13rem,17cqw)]",
      skeleton: twoLineSkeleton,
    },
    cell: ({ row }) => <RightNowCell driver={row.original} />,
  },
  {
    accessorKey: "completedLoads",
    header: "Loads",
    // All time, so a new driver reads as new rather than as idle.
    meta: {
      hideOnPhone: true,
      label: "Loads completed",
      className:
        "hidden w-[max(5rem,7cqw)] text-right tabular-nums @5xl/drivers:table-cell",
      skeleton: <Skeleton className="ml-auto h-4 w-8" />,
    },
    cell: ({ row }) =>
      row.original.completedLoads === 0 ? unset : row.original.completedLoads,
  },
  {
    accessorKey: "onTimePercent",
    header: "On time",
    meta: {
      hideOnPhone: true,
      label: "On time",
      className: "hidden w-[max(6rem,8cqw)] text-right @5xl/drivers:table-cell",
      skeleton: <Skeleton className="ml-auto h-4 w-10" />,
    },
    cell: ({ row }) => <OnTimeCell percent={row.original.onTimePercent} />,
  },
  {
    id: "location",
    // An accessor so the Display menu lists the column.
    accessorFn: (driver) => driver.id,
    header: "Location",
    meta: {
      hideOnPhone: true,
      label: "Location",
      className: "hidden w-[max(14rem,18cqw)] @[72rem]/drivers:table-cell",
      skeleton: twoLineSkeleton,
    },
    cell: ({ row }) => <LocationCell driver={row.original} />,
  },
  {
    id: "equipment",
    header: "Equipment",
    // Phones keep the name, status and load; the detail page has the rest.
    meta: {
      hideOnPhone: true,
      className: "hidden w-[max(9rem,11cqw)] md:table-cell",
      skeleton: twoLineSkeleton,
    },
    cell: ({ row }) => <EquipmentCell driver={row.original} />,
  },
];

type DriverCellProps = { driver: RosterDriverListItem };

/** What the driver is doing: the load they run or are offered, or free. */
function RightNowCell({ driver }: DriverCellProps) {
  if (driver.archivedAt) {
    return (
      <span className="text-muted-foreground">Can&apos;t take new loads</span>
    );
  }

  const { availability } = driver;

  if (availability.status === "free") {
    return <span className="text-foreground/90">Free now</span>;
  }

  // The load belongs to a customer outside the viewer's teams: the state
  // shows, the load does not.
  if (availability.delivery === null) {
    return (
      <span className="text-muted-foreground">Another team&apos;s load</span>
    );
  }

  return (
    <div className="grid min-w-0 gap-px">
      <Link
        className="text-control w-fit font-mono font-medium underline-offset-4 hover:underline"
        params={{ id: availability.delivery.id }}
        to="/deliveries/$id"
      >
        {availability.delivery.loadNumber}
      </Link>
      <span className="text-muted-foreground text-meta truncate">
        {availability.status === "pending_request" ? (
          "Waiting for their reply"
        ) : (
          <LastSeen lastLocationAt={availability.lastLocationAt} />
        )}
      </span>
    </div>
  );
}

type LastSeenProps = { lastLocationAt: string | null };

function LastSeen({ lastLocationAt }: LastSeenProps) {
  if (!lastLocationAt) {
    return "No location yet";
  }

  return (
    <>
      Seen <OrganizationRelativeTime value={lastLocationAt} />
    </>
  );
}

/**
 * Where the driver is, from the roster's positions: the list itself carries
 * no place, and one request serves every row and the map.
 */
function LocationCell({ driver }: DriverCellProps) {
  const { activeOrganizationId } = useActiveOrganization();

  const { data } = useQuery({
    ...rosterDriversQueries.positions(activeOrganizationId ?? ""),
    // Archived drivers take no loads and are not placed.
    enabled: Boolean(activeOrganizationId) && driver.archivedAt === null,
  });

  const located = data?.find(({ id }) => id === driver.id);
  const location = located ? rosterDriverLocation(located) : null;

  if (!location?.place) {
    return unset;
  }

  return (
    <div className="grid min-w-0 gap-px">
      <span className="text-foreground/90 truncate">{location.place}</span>
      {/* "Seen 2 h ago" is already under the load in Right now. */}
      {located?.availability.status === "on_load" ? null : (
        <span className="text-muted-foreground text-meta truncate">
          {location.source}
        </span>
      )}
    </div>
  );
}

function EquipmentCell({ driver }: DriverCellProps) {
  if (!driver.truckNumber && !driver.trailerNumber) {
    return unset;
  }

  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-2 text-xs leading-normal">
      <dt className="text-muted-foreground">Truck</dt>
      <dd className="font-mono">{driver.truckNumber ?? "—"}</dd>
      <dt className="text-muted-foreground">Trailer</dt>
      <dd className="font-mono">{driver.trailerNumber ?? "—"}</dd>
    </dl>
  );
}
