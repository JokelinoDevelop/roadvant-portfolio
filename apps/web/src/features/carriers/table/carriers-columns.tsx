import { Link } from "@tanstack/react-router";
import type { ColumnDef } from "@tanstack/react-table";

import { OrganizationDate } from "@/components/app/organization-time";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Skeleton } from "@/components/ui/skeleton";
import { OnTimeCell } from "@/features/analytics/tables/analytics-cells";
import { getInitials } from "@/utils/get-initials";

import type { CarrierListItem } from "../carriers.types";
import { CarrierStatusChip } from "../shared/carrier-status-chip";
import { CarriersRowActions } from "./carriers-row-actions";

const unset = <span className="text-subtle-foreground">—</span>;

/** The carrier directory's columns; the last holds each row's More. */
export function carriersColumns(
  organizationId: string
): ColumnDef<CarrierListItem>[] {
  return [
    {
      accessorKey: "name",
      header: "Carrier",
      // The row is the carrier: its name is not a property to hide.
      enableHiding: false,
      meta: {
        className:
          "w-auto max-md:first:pl-3 max-md:[&_[data-slot=avatar]]:hidden",
        skeleton: (
          <div className="flex items-center gap-3">
            <Skeleton className="size-7" />
            <div className="grid gap-1.5">
              <Skeleton className="h-4 w-36" />
              <Skeleton className="h-3 w-28" />
            </div>
          </div>
        ),
      },
      cell: ({ row }) => (
        <div className="flex min-w-0 items-center gap-3">
          <Avatar>
            <AvatarFallback>{getInitials(row.original.name)}</AvatarFallback>
          </Avatar>
          <div className="grid min-w-0 gap-px">
            <Link
              className="truncate font-medium underline-offset-4 hover:underline focus-visible:underline"
              params={{ carrierId: row.original.id }}
              to="/carriers/$carrierId"
            >
              {row.original.name}
            </Link>
            <span className="text-muted-foreground text-meta truncate">
              {authorityNumbers(row.original) ?? "No MC or DOT number"}
            </span>
          </div>
        </div>
      ),
    },
    {
      accessorKey: "status",
      header: "Status",
      meta: {
        label: "Status",
        className: "w-[max(8rem,11cqw)] max-md:w-21",
        skeleton: <Skeleton className="h-5 w-16" />,
      },
      cell: ({ row }) => <CarrierStatusChip carrier={row.original} />,
    },
    {
      id: "contact",
      header: "Contact",
      // Phones keep the name and status; the carrier's page has the rest.
      meta: {
        hideOnPhone: true,
        className: "hidden w-[max(16rem,20cqw)] @5xl/carriers:table-cell",
      },
      cell: ({ row }) => <ContactCell carrier={row.original} />,
    },
    {
      accessorKey: "completedLoads",
      header: "Loads",
      // All time, so a new carrier reads as new rather than as idle.
      meta: {
        hideOnPhone: true,
        label: "Loads completed",
        className:
          "hidden w-[max(5rem,7cqw)] text-right tabular-nums @3xl/carriers:table-cell",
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
        className:
          "hidden w-[max(6rem,8cqw)] text-right @3xl/carriers:table-cell",
        skeleton: <Skeleton className="ml-auto h-4 w-10" />,
      },
      cell: ({ row }) => <OnTimeCell percent={row.original.onTimePercent} />,
    },
    {
      accessorKey: "lastLoadAt",
      header: "Last load",
      meta: {
        hideOnPhone: true,
        label: "Last load",
        className: "hidden w-[max(8rem,11cqw)] @6xl/carriers:table-cell",
        skeleton: <Skeleton className="h-4 w-20" />,
      },
      cell: ({ row }) =>
        row.original.lastLoadAt ? (
          <OrganizationDate value={row.original.lastLoadAt} />
        ) : (
          unset
        ),
    },
    {
      accessorKey: "driverCount",
      header: "Drivers",
      meta: {
        hideOnPhone: true,
        label: "Drivers",
        className:
          "hidden w-[max(5rem,7cqw)] text-right tabular-nums md:table-cell",
        skeleton: <Skeleton className="ml-auto h-4 w-6" />,
      },
      cell: ({ row }) =>
        row.original.driverCount === 0 ? unset : row.original.driverCount,
    },
    {
      id: "actions",
      header: () => <span className="sr-only">Actions</span>,
      enableHiding: false,
      // Room for "More" alone: a narrower gutter than the table's edge.
      meta: { className: "w-[70px] pl-0.5 last:pr-2" },
      cell: ({ row }) => (
        <CarriersRowActions
          carrier={row.original}
          organizationId={organizationId}
        />
      ),
    },
  ];
}

/** "MC 804512 · DOT 2291847", or whichever of the two the carrier has. */
function authorityNumbers(carrier: CarrierListItem) {
  const numbers = [
    carrier.mcNumber ? `MC ${carrier.mcNumber}` : null,
    carrier.dotNumber ? `DOT ${carrier.dotNumber}` : null,
  ].filter(Boolean);

  return numbers.length > 0 ? numbers.join(" · ") : null;
}

type ContactCellProps = { carrier: CarrierListItem };

/** The person to call, with the phone or dispatch inbox below. */
function ContactCell({ carrier }: ContactCellProps) {
  const reach = carrier.contactPhone ?? carrier.dispatchEmail;

  if (!carrier.contactName && !reach) {
    return <div className="flex min-h-10 items-center">{unset}</div>;
  }

  // Two lines tall even with one, so every row is the same height.
  return (
    <div className="grid min-h-10 min-w-0 content-center gap-px">
      <span className="truncate">{carrier.contactName ?? reach}</span>
      {carrier.contactName && reach ? (
        <span className="text-muted-foreground text-meta truncate">
          {reach}
        </span>
      ) : null}
    </div>
  );
}
