import {
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
} from "@tanstack/react-table";
import type { Column, ColumnDef, SortingState } from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { useState } from "react";

import { DataTable } from "@/components/table/data-table";

type SortableHeaderProps<TData> = {
  column: Column<TData>;
  label: string;
};

/** A column header that sorts on click; the table cell carries `aria-sort`. */
export function SortableHeader<TData>({
  column,
  label,
}: SortableHeaderProps<TData>) {
  const direction = column.getIsSorted();

  let Icon = ArrowUpDown;

  if (direction === "asc") {
    Icon = ArrowUp;
  } else if (direction === "desc") {
    Icon = ArrowDown;
  }

  return (
    <button
      className="hover:text-foreground focus-visible:outline-ring -mx-1 inline-flex items-center gap-1 rounded px-1 focus-visible:outline-2"
      onClick={column.getToggleSortingHandler()}
      type="button"
    >
      {label}
      <Icon aria-hidden className="size-3" />
    </button>
  );
}

type AnalyticsTableProps<TData> = {
  columns: ColumnDef<TData>[];
  data: TData[];
  emptyMessage: string;
  initialSorting: SortingState;
  /** No report yet: show skeleton rows. */
  loading: boolean;
};

/**
 * A client-sorted table of every row; the report is small and already
 * complete. It scrolls inside the card that holds it, under a header that
 * stays put.
 */
export function AnalyticsTable<TData>({
  columns,
  data,
  emptyMessage,
  initialSorting,
  loading,
}: AnalyticsTableProps<TData>) {
  const [sorting, setSorting] = useState<SortingState>(initialSorting);

  // oxlint-disable-next-line react/incompatible-library -- TanStack Table's API is not memoizable; nothing here is passed to memoized children.
  const table = useReactTable({
    columns,
    data,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    onSortingChange: setSorting,
    state: { sorting },
  });

  return (
    <div className="@container min-w-0 overflow-x-auto md:overflow-x-clip">
      <DataTable
        emptyMessage={emptyMessage}
        loading={loading}
        stickyHeader
        table={table}
        tableClassName="min-w-md [&_td.text-right]:font-mono"
      />
    </div>
  );
}
