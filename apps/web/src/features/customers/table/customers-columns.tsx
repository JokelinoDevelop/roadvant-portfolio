import { Link } from "@tanstack/react-router";
import type { ColumnDef } from "@tanstack/react-table";

import { OrganizationDate } from "@/components/app/organization-time";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Skeleton } from "@/components/ui/skeleton";
import { OnTimeCell } from "@/features/analytics/tables/analytics-cells";
import { getInitials } from "@/utils/get-initials";

import type { CustomerListItem } from "../customers.types";
import { CustomersRowActions } from "./customers-row-actions";

const unset = <span className="text-subtle-foreground">—</span>;

/** The customer directory's columns; the last holds each row's More. */
export function customersColumns(
  organizationId: string
): ColumnDef<CustomerListItem>[] {
  return [
    {
      accessorKey: "name",
      header: "Company",
      // The row is the customer: its name is not a property to hide.
      enableHiding: false,
      meta: {
        className: "w-full @6xl/customers:w-auto",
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
          <Avatar shape="square">
            <AvatarFallback>{getInitials(row.original.name)}</AvatarFallback>
          </Avatar>
          {/* Two lines tall even with one, so every row is the same height. */}
          <div className="grid min-h-10 min-w-0 content-center gap-px">
            <Link
              className="truncate font-medium underline-offset-4 hover:underline focus-visible:underline"
              params={{ customerId: row.original.id }}
              to="/customers/$customerId"
            >
              {row.original.name}
            </Link>
            {row.original.email || row.original.phone ? (
              <span className="text-muted-foreground text-meta truncate">
                {[row.original.email, row.original.phone]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            ) : null}
          </div>
        </div>
      ),
    },
    {
      id: "teams",
      // An accessor so the Display menu lists the column.
      accessorFn: (customer) => customer.teams.length,
      header: "Teams",
      meta: {
        hideOnPhone: true,
        label: "Teams",
        className:
          "hidden w-52 @6xl/customers:w-[20%] @4xl/customers:table-cell",
        skeleton: <Skeleton className="h-5 w-24" />,
      },
      cell: ({ row }) =>
        row.original.teams.length === 0 ? (
          <span className="text-muted-foreground">No team</span>
        ) : (
          <span className="text-control wrap-anywhere whitespace-normal">
            {row.original.teams.map((team) => team.name).join(", ")}
          </span>
        ),
    },
    {
      accessorKey: "openLoads",
      header: "Active",
      // What is running for them now; the rest of the record is all time.
      meta: {
        hideOnPhone: true,
        label: "Active loads",
        className:
          "hidden w-20 @6xl/customers:w-[8%] text-right tabular-nums md:table-cell",
        skeleton: <Skeleton className="ml-auto h-4 w-6" />,
      },
      cell: ({ row }) =>
        row.original.openLoads === 0 ? unset : row.original.openLoads,
    },
    {
      accessorKey: "loadCount",
      header: "Loads",
      meta: {
        hideOnPhone: true,
        label: "Loads",
        className:
          "hidden w-20 @6xl/customers:w-[8%] text-right tabular-nums md:table-cell",
        skeleton: <Skeleton className="ml-auto h-4 w-8" />,
      },
      cell: ({ row }) =>
        row.original.loadCount === 0 ? unset : row.original.loadCount,
    },
    {
      accessorKey: "onTimePercent",
      header: "On time",
      meta: {
        hideOnPhone: true,
        label: "On time",
        className:
          "hidden w-24 @6xl/customers:w-[10%] text-right @3xl/customers:table-cell",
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
        className:
          "hidden w-32 @6xl/customers:w-[12%] @3xl/customers:table-cell",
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
      id: "actions",
      header: () => <span className="sr-only">Actions</span>,
      enableHiding: false,
      // Room for "More" alone: a narrower gutter than the table's edge.
      meta: { className: "w-[70px] pl-0.5 last:pr-2" },
      cell: ({ row }) => (
        <CustomersRowActions
          customer={row.original}
          organizationId={organizationId}
        />
      ),
    },
  ];
}
