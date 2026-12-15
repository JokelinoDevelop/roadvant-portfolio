import type { Table } from "@tanstack/react-table";
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
} from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import { PAGE_SIZE_OPTIONS } from "./page-size-options";

type DataTablePaginationProps<TData> = {
  noun?: string;
  renderResultCount?: (range: {
    end: number;
    start: number;
    total: number;
  }) => ReactNode;
  table: Table<TData>;
};

export function DataTablePagination<TData>({
  renderResultCount,
  noun = "results",
  table,
}: DataTablePaginationProps<TData>) {
  const { pageIndex, pageSize } = table.getState().pagination;
  const pageCount = Math.max(1, table.getPageCount());
  const showNavigation = pageCount > 1 || pageIndex > 0;
  const totalRows = table.getRowCount();
  const loadedRows = table.getRowModel().rows.length;
  const start = loadedRows === 0 ? 0 : pageIndex * pageSize + 1;
  const end =
    loadedRows === 0 ? 0 : Math.min(start + loadedRows - 1, totalRows);

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-3">
      {/* The selection count lives in `DataTableSelectionBar` — showing it here
          too would just be the same number in two places. */}
      <p className="text-muted-foreground text-sm">
        {renderResultCount
          ? renderResultCount({ end, start, total: totalRows })
          : totalRows === 0
            ? `0 ${noun}`
            : `Showing ${start}–${end} of ${totalRows} ${noun}`}
      </p>

      {showNavigation || totalRows > PAGE_SIZE_OPTIONS[0] ? (
        <div className="flex flex-wrap items-center gap-3 sm:gap-4">
          <div className="flex items-center gap-2">
            <span className="text-muted-foreground text-sm whitespace-nowrap">
              Rows per page
            </span>
            <Select
              onValueChange={(value) => table.setPageSize(Number(value))}
              value={pageSize}
            >
              <SelectTrigger
                aria-label="Rows per page"
                className="w-18"
                size="sm"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PAGE_SIZE_OPTIONS.map((size) => (
                  <SelectItem key={size} value={size}>
                    {size}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {showNavigation ? (
            <>
              <span className="text-sm font-medium whitespace-nowrap tabular-nums">
                Page {pageIndex + 1} of {pageCount}
              </span>

              <div className="flex items-center gap-1">
                <Button
                  aria-label="Go to first page"
                  disabled={!table.getCanPreviousPage()}
                  onClick={() => table.setPageIndex(0)}
                  size="icon-sm"
                  variant="outline"
                >
                  <ChevronsLeft />
                </Button>
                <Button
                  aria-label="Go to previous page"
                  disabled={!table.getCanPreviousPage()}
                  onClick={() => table.previousPage()}
                  size="icon-sm"
                  variant="outline"
                >
                  <ChevronLeft />
                </Button>
                <Button
                  aria-label="Go to next page"
                  disabled={!table.getCanNextPage()}
                  onClick={() => table.nextPage()}
                  size="icon-sm"
                  variant="outline"
                >
                  <ChevronRight />
                </Button>
                <Button
                  aria-label="Go to last page"
                  disabled={!table.getCanNextPage()}
                  onClick={() => table.setPageIndex(pageCount - 1)}
                  size="icon-sm"
                  variant="outline"
                >
                  <ChevronsRight />
                </Button>
              </div>
            </>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
