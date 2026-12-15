import type { ColumnDef } from "@tanstack/react-table";

import { formatMiles, formatMinutes } from "@/lib/metric-format";

import type {
  AnalyticsCarrierRow,
  AnalyticsCustomerRow,
  AnalyticsDriverRow,
  AnalyticsLaneRow,
} from "../analytics.types";
import { laneLabel } from "../shared/lane-label";
import { MarginAmount } from "../shared/margin-amount";
import {
  CarrierNameCell,
  CustomerNameCell,
  DriverNameCell,
  LoadsCell,
  OnTimeCell,
} from "./analytics-cells";
import { SortableHeader } from "./analytics-table";

const NUMERIC = "w-[max(6rem,13cqw)] text-right tabular-nums";

/** Sorting treats "nothing measured" as missing so it sinks to the bottom. */
function measured(value: number | null): number | undefined {
  return value ?? undefined;
}

export const driverColumns: ColumnDef<AnalyticsDriverRow>[] = [
  {
    accessorKey: "name",
    header: ({ column }) => <SortableHeader column={column} label="Driver" />,
    meta: { className: "w-auto" },
    cell: ({ row }) => <DriverNameCell row={row.original} />,
  },
  {
    accessorKey: "completed",
    header: ({ column }) => <SortableHeader column={column} label="Loads" />,
    meta: { className: "w-20 text-right tabular-nums sm:w-[max(7rem,14cqw)]" },
    cell: LoadsCell,
    sortDescFirst: true,
  },
  {
    id: "onTimePercent",
    accessorFn: (row) => measured(row.onTimePercent),
    // Nothing measured sorts last in either direction.
    sortUndefined: "last",
    header: ({ column }) => <SortableHeader column={column} label="On time" />,
    meta: { className: NUMERIC },
    cell: ({ row }) => <OnTimeCell percent={row.original.onTimePercent} />,
    sortDescFirst: true,
  },
  {
    id: "averageDwellMinutes",
    accessorFn: (row) => measured(row.averageDwellMinutes),
    sortUndefined: "last",
    header: ({ column }) => (
      <SortableHeader column={column} label="Avg dwell" />
    ),
    meta: { hideOnPhone: true, className: NUMERIC },
    cell: ({ row }) => formatMinutes(row.original.averageDwellMinutes),
    sortDescFirst: true,
  },
  {
    accessorKey: "plannedMiles",
    header: ({ column }) => <SortableHeader column={column} label="Miles" />,
    meta: { hideOnPhone: true, className: NUMERIC },
    // No routed distance on any of the driver's loads is unknown, not zero.
    cell: ({ row }) =>
      row.original.plannedMiles > 0 ? (
        formatMiles(row.original.plannedMiles)
      ) : (
        <span className="text-subtle-foreground">—</span>
      ),
    sortDescFirst: true,
  },
];

export const customerColumns: ColumnDef<AnalyticsCustomerRow>[] = [
  {
    accessorKey: "name",
    header: ({ column }) => <SortableHeader column={column} label="Customer" />,
    meta: { className: "w-auto" },
    cell: ({ row }) => (
      <CustomerNameCell id={row.original.customerId} name={row.original.name} />
    ),
  },
  {
    accessorKey: "completed",
    header: ({ column }) => <SortableHeader column={column} label="Loads" />,
    meta: { className: "w-20 text-right tabular-nums sm:w-[max(7rem,14cqw)]" },
    cell: LoadsCell,
    sortDescFirst: true,
  },
  {
    id: "onTimePercent",
    accessorFn: (row) => measured(row.onTimePercent),
    // Nothing measured sorts last in either direction.
    sortUndefined: "last",
    header: ({ column }) => <SortableHeader column={column} label="On time" />,
    meta: { className: NUMERIC },
    cell: ({ row }) => <OnTimeCell percent={row.original.onTimePercent} />,
    sortDescFirst: true,
  },
  {
    accessorKey: "detentionCandidates",
    header: ({ column }) => (
      <SortableHeader column={column} label="Detention" />
    ),
    meta: { hideOnPhone: true, className: NUMERIC },
    sortDescFirst: true,
  },
];

export const carrierColumns: ColumnDef<AnalyticsCarrierRow>[] = [
  {
    accessorKey: "name",
    header: ({ column }) => <SortableHeader column={column} label="Carrier" />,
    meta: { className: "w-auto" },
    cell: ({ row }) => (
      <CarrierNameCell id={row.original.carrierId} name={row.original.name} />
    ),
  },
  {
    accessorKey: "completed",
    header: ({ column }) => <SortableHeader column={column} label="Loads" />,
    meta: { className: "w-20 text-right tabular-nums sm:w-[max(7rem,14cqw)]" },
    cell: LoadsCell,
    sortDescFirst: true,
  },
  {
    id: "onTimePercent",
    accessorFn: (row) => measured(row.onTimePercent),
    // Nothing measured sorts last in either direction.
    sortUndefined: "last",
    header: ({ column }) => <SortableHeader column={column} label="On time" />,
    meta: { className: NUMERIC },
    cell: ({ row }) => <OnTimeCell percent={row.original.onTimePercent} />,
    sortDescFirst: true,
  },
  {
    id: "averageDwellMinutes",
    accessorFn: (row) => measured(row.averageDwellMinutes),
    sortUndefined: "last",
    header: ({ column }) => (
      <SortableHeader column={column} label="Avg dwell" />
    ),
    meta: { hideOnPhone: true, className: NUMERIC },
    cell: ({ row }) => formatMinutes(row.original.averageDwellMinutes),
    sortDescFirst: true,
  },
  {
    accessorKey: "detentionCandidates",
    header: ({ column }) => (
      <SortableHeader column={column} label="Detention" />
    ),
    meta: { hideOnPhone: true, className: NUMERIC },
    sortDescFirst: true,
  },
];

export const laneColumns: ColumnDef<AnalyticsLaneRow>[] = [
  {
    id: "lane",
    accessorFn: (row) => laneLabel(row),
    header: ({ column }) => <SortableHeader column={column} label="Lane" />,
    meta: { className: "w-auto" },
    cell: ({ row }) => (
      <span className="block truncate font-medium">
        {laneLabel(row.original)}
      </span>
    ),
  },
  {
    accessorKey: "completed",
    header: ({ column }) => <SortableHeader column={column} label="Loads" />,
    meta: { className: "w-20 text-right tabular-nums sm:w-[max(7rem,14cqw)]" },
    cell: LoadsCell,
    sortDescFirst: true,
  },
  {
    id: "onTimePercent",
    accessorFn: (row) => measured(row.onTimePercent),
    sortUndefined: "last",
    header: ({ column }) => <SortableHeader column={column} label="On time" />,
    meta: { className: NUMERIC },
    cell: ({ row }) => <OnTimeCell percent={row.original.onTimePercent} />,
    sortDescFirst: true,
  },
  {
    id: "averageDwellMinutes",
    accessorFn: (row) => measured(row.averageDwellMinutes),
    sortUndefined: "last",
    header: ({ column }) => (
      <SortableHeader column={column} label="Avg dwell" />
    ),
    meta: { hideOnPhone: true, className: NUMERIC },
    cell: ({ row }) => formatMinutes(row.original.averageDwellMinutes),
    sortDescFirst: true,
  },
  {
    accessorKey: "detentionCandidates",
    header: ({ column }) => (
      <SortableHeader column={column} label="Detention" />
    ),
    meta: { hideOnPhone: true, className: NUMERIC },
    sortDescFirst: true,
  },
];

/**
 * Rate minus carrier rate over the group's loads that have both. The report
 * fills it only for roles that may see carrier pay; the column is shown only
 * then.
 */
function marginColumn<
  TRow extends { marginCents: number | null },
>(): ColumnDef<TRow> {
  return {
    id: "marginCents",
    accessorFn: (row) => measured(row.marginCents),
    sortUndefined: "last",
    header: ({ column }) => <SortableHeader column={column} label="Margin" />,
    meta: {
      hideOnPhone: true,
      className: "w-[max(7rem,14cqw)] text-right tabular-nums",
    },
    cell: ({ row }) => <MarginAmount marginCents={row.original.marginCents} />,
    sortDescFirst: true,
  };
}

export const customerColumnsWithMargin: ColumnDef<AnalyticsCustomerRow>[] = [
  ...customerColumns,
  marginColumn<AnalyticsCustomerRow>(),
];

export const carrierColumnsWithMargin: ColumnDef<AnalyticsCarrierRow>[] = [
  ...carrierColumns,
  marginColumn<AnalyticsCarrierRow>(),
];

export const laneColumnsWithMargin: ColumnDef<AnalyticsLaneRow>[] = [
  ...laneColumns,
  marginColumn<AnalyticsLaneRow>(),
];
