import { useNavigate, useSearch } from "@tanstack/react-router";
import {
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  useReactTable,
  type ColumnDef,
  type PaginationState,
  type RowSelectionState,
} from "@tanstack/react-table";
import { useState } from "react";

import { useTablePreferences } from "./use-table-preferences";

type UseDataTableProps<TData> = {
  preferenceKey?: string;
  columns: ColumnDef<TData>[];
  data: TData[];
  /**
   * Total number of rows the API reports. Pass it when the API owns pagination
   * and filtering; omit it to let the table paginate and filter `data` in the
   * browser.
   */
  rowCount?: number;
};

/**
 * Wires a TanStack Table to the URL.
 *
 * `page`, `pageSize` and `search` come from the route's search params so a
 * table's position survives a refresh and can be linked to. Purely visual state
 * (column visibility, row selection) stays local — it has no business in a URL.
 *
 * Search params are read non-strictly because the hook can't know which route
 * renders it, the same trade-off `TableSearch` makes.
 */
export function useDataTable<TData extends { id: string }>({
  columns,
  data,
  preferenceKey,
  rowCount,
}: UseDataTableProps<TData>) {
  const search = useSearch({ strict: false });
  const navigate = useNavigate();

  const { density, columnVisibility, setColumnVisibility } =
    useTablePreferences(preferenceKey);
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});

  // Defaults mirror the route search schemas, and only apply on a route that
  // renders a table without declaring the params.
  const pagination: PaginationState = {
    pageIndex: (search.page ?? 1) - 1,
    pageSize: search.pageSize ?? 10,
  };

  // With a row count the server has already paginated and filtered, so the
  // table must not do either a second time over the rows of the current page.
  const isServerDriven = rowCount !== undefined;

  const table = useReactTable({
    columns,
    data,
    getCoreRowModel: getCoreRowModel(),
    getRowId: (row) => row.id,
    onColumnVisibilityChange: setColumnVisibility,
    onPaginationChange: (updater) => {
      const next =
        typeof updater === "function" ? updater(pagination) : updater;

      const pageSizeChanged = next.pageSize !== pagination.pageSize;

      navigate({
        to: ".",
        search: (prev) => ({
          ...prev,
          // A larger/smaller page shifts every row — go back to page 1.
          page: pageSizeChanged ? 1 : next.pageIndex + 1,
          pageSize: next.pageSize,
        }),
      });
    },
    onRowSelectionChange: setRowSelection,
    ...(isServerDriven
      ? {
          manualFiltering: true,
          manualPagination: true,
          manualSorting: true,
          rowCount,
        }
      : {
          getFilteredRowModel: getFilteredRowModel(),
          getPaginationRowModel: getPaginationRowModel(),
        }),
    state: {
      columnVisibility,
      pagination,
      rowSelection,
    },
  });

  return { table, density };
}
