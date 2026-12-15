import { flexRender } from "@tanstack/react-table";
import type {
  ColumnMeta,
  RowData,
  SortDirection,
  Table as TableType,
} from "@tanstack/react-table";
import { Fragment } from "react";
import type { MouseEvent, ReactNode } from "react";

import { EmptyState } from "@/components/app/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableGroupRow,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";

declare module "@tanstack/react-table" {
  interface ColumnMeta<TData extends RowData, TValue> {
    /** The column's name in the Display menu's properties; defaults to its id. */
    label?: string;
    /** Placeholder rendered in a cell while the table is loading. */
    skeleton?: ReactNode;
    /**
     * Extra classes applied to the header cell and every body cell of this
     * column — this is where a column declares its width and alignment.
     *
     * For fixed layout, leave the identity column unsized to take the
     * remaining width. Use container units for columns that should grow
     * with their table and fixed widths for checkboxes and actions.
     */
    className?: string;
    /**
     * Drops the column below `md`, so a phone keeps only the key columns and
     * the table fits the width instead of scrolling sideways.
     */
    hideOnPhone?: boolean;
  }
}

/** A column's own classes, plus hiding it on a phone when it asks to be. */
function columnClassName<TData extends RowData>(
  meta: ColumnMeta<TData, unknown> | undefined
) {
  return cn(meta?.className, meta?.hideOnPhone && "max-md:hidden");
}

const SKELETON_ROW_COUNT = 10;

/**
 * What a row holds that takes its own clicks. Base UI draws a checkbox and a
 * switch as a `span` with a role, not as a native control, so the roles are
 * named too: a row's select box must select, never open the row.
 */
const ROW_CONTROLS =
  'a, button, input, select, textarea, label, [role="checkbox"], [role="switch"], [role="button"]';

/**
 * A click on the row itself, not on one of its controls or on something
 * portalled out of it (a dialog or menu opened from the row), whose clicks
 * still bubble here through the React tree.
 */
function isOwnRowClick(event: MouseEvent<HTMLTableRowElement>) {
  if (
    !(event.target instanceof Node) ||
    !event.currentTarget.contains(event.target)
  ) {
    return false;
  }

  return !(
    event.target instanceof Element && event.target.closest(ROW_CONTROLS)
  );
}

/** Exposes a sorted column's direction to assistive technology. */
function ariaSort(direction: false | SortDirection) {
  if (direction === "asc") {
    return "ascending";
  }

  return direction === "desc" ? "descending" : undefined;
}

type DataTableProps<TData> = {
  table: TableType<TData>;
  onRowClick?: (row: TData) => void;
  /** Pointer entered a row, e.g. to prefetch what opening it will show. */
  onRowHover?: (row: TData) => void;
  onRowDoubleClick?: (row: TData) => void;
  /** Marks the row shown elsewhere, e.g. in a preview panel. */
  isRowSelected?: (row: TData) => boolean;
  /** Tints a row pointed at elsewhere, e.g. its marker hovered on a map. */
  isRowHighlighted?: (row: TData) => boolean;
  /** No rows to show yet — the first load of these params. */
  loading?: boolean;
  /**
   * Rows are on screen but belong to the *previous* params — pass
   * `isPlaceholderData` here. See the two states in `DataTableProgress`.
   */
  stale?: boolean;
  emptyMessage?: ReactNode;
  tableClassName?: string;
  density?: "comfortable" | "compact";
  /**
   * The section a row belongs to. A header row is drawn wherever the group
   * changes, so pass rows already ordered by group.
   */
  rowGroup?: (row: TData) => DataTableRowGroup;
  /** Keeps the header row under the top bar; see `Table`'s `stickyHeader`. */
  stickyHeader?: boolean;
};

export type DataTableRowGroup = { id: string; header: ReactNode };

export function DataTable<TData>({
  table,
  onRowClick,
  onRowHover,
  onRowDoubleClick,
  isRowSelected,
  isRowHighlighted,
  loading = false,
  stale = false,
  emptyMessage = "No results.",
  tableClassName,
  density,
  rowGroup,
  stickyHeader = false,
}: DataTableProps<TData>) {
  const visibleColumns = table.getVisibleLeafColumns();
  const rows = table.getRowModel().rows;
  const empty = !loading && rows.length === 0;
  // With its extra columns gone, a phone's table fits the width.
  const fitsPhone = visibleColumns.some(
    (column) => column.columnDef.meta?.hideOnPhone
  );

  return (
    <div
      aria-busy={loading || stale}
      className={cn(
        "relative w-full overflow-hidden rounded-md",
        stickyHeader && "md:overflow-clip"
      )}
    >
      <DataTableProgress active={stale} />
      {/*
        Fixed layout, so column widths come from the column defs instead of from
        whatever happens to be in the rows. Anything that doesn't declare a
        width in `meta.className` splits the leftover space evenly — size the
        checkbox and actions columns and the data columns space themselves.
        Below `min-w`, the container scrolls rather than crushing the columns.
      */}
      <Table
        className={cn(
          "min-w-3xl table-fixed",
          tableClassName,
          fitsPhone && "max-md:min-w-0"
        )}
        density={density}
        stickyHeader={stickyHeader}
      >
        <TableHeader>
          {table.getHeaderGroups().map((headerGroup) => (
            <TableRow key={headerGroup.id}>
              {headerGroup.headers.map((header) => (
                <TableHead
                  key={header.id}
                  aria-sort={ariaSort(header.column.getIsSorted())}
                  className={columnClassName(header.column.columnDef.meta)}
                >
                  {header.isPlaceholder
                    ? null
                    : flexRender(
                        header.column.columnDef.header,
                        header.getContext()
                      )}
                </TableHead>
              ))}
            </TableRow>
          ))}
        </TableHeader>
        <TableBody
          className={cn(
            "transition-opacity duration-200",
            // `delay-150` is a debounce, not decoration: a transition that is
            // cancelled before it starts never paints, so a fetch that resolves
            // quickly leaves the rows untouched instead of flashing them.
            stale && "pointer-events-none opacity-75 delay-150"
          )}
        >
          {loading
            ? Array.from({ length: SKELETON_ROW_COUNT }, (_, rowIndex) => (
                <TableRow key={rowIndex}>
                  {visibleColumns.map((column) => (
                    <TableCell
                      key={column.id}
                      className={columnClassName(column.columnDef.meta)}
                    >
                      {column.columnDef.meta?.skeleton ?? (
                        <Skeleton className="h-4 w-24" />
                      )}
                    </TableCell>
                  ))}
                </TableRow>
              ))
            : rows.map((row, rowIndex) => {
                const group = rowGroup?.(row.original);
                const previousRow = rows[rowIndex - 1];

                const startsGroup =
                  group !== undefined &&
                  (previousRow === undefined ||
                    rowGroup?.(previousRow.original).id !== group.id);

                return (
                  <Fragment key={row.id}>
                    {startsGroup ? (
                      <TableGroupRow colSpan={visibleColumns.length}>
                        {group.header}
                      </TableGroupRow>
                    ) : null}
                    <TableRow
                      className={cn(
                        onRowClick && "cursor-pointer",
                        isRowHighlighted?.(row.original) && "bg-muted"
                      )}
                      aria-selected={isRowSelected?.(row.original) || undefined}
                      data-state={row.getIsSelected() && "selected"}
                      onClick={(event) => {
                        if (isOwnRowClick(event)) {
                          onRowClick?.(row.original);
                        }
                      }}
                      onDoubleClick={
                        onRowDoubleClick
                          ? (event) => {
                              if (isOwnRowClick(event)) {
                                onRowDoubleClick(row.original);
                              }
                            }
                          : undefined
                      }
                      onPointerEnter={
                        onRowHover ? () => onRowHover(row.original) : undefined
                      }
                    >
                      {row.getVisibleCells().map((cell) => (
                        <TableCell
                          key={cell.id}
                          className={columnClassName(
                            cell.column.columnDef.meta
                          )}
                        >
                          {flexRender(
                            cell.column.columnDef.cell,
                            cell.getContext()
                          )}
                        </TableCell>
                      ))}
                    </TableRow>
                  </Fragment>
                );
              })}
        </TableBody>
      </Table>
      {empty ? <DataTableEmpty message={emptyMessage} /> : null}
    </div>
  );
}

type DataTableEmptyProps = { message: ReactNode };

function DataTableEmpty({ message }: DataTableEmptyProps) {
  return typeof message === "string" ? (
    <EmptyState compact illustration="no-results" title={message} />
  ) : (
    message
  );
}

type DataTableProgressProps = {
  active: boolean;
};

/**
 * Indeterminate sweep across the top edge of the table, shown while rows that
 * are already on screen are being replaced.
 *
 * It overlays the border rather than taking layout space, so switching pages
 * never nudges the table. Reuses the `shimmer` keyframes behind `Skeleton` so
 * both loading states move at the same rhythm.
 */
function DataTableProgress({ active }: DataTableProgressProps) {
  if (!active) {
    return null;
  }

  return (
    <div
      aria-hidden
      className="bg-info/10 absolute inset-x-0 top-0 z-20 h-0.5 overflow-hidden transition-opacity delay-150 duration-150 starting:opacity-0"
    >
      <div className="via-info size-full bg-linear-to-r from-transparent to-transparent motion-safe:animate-[shimmer_1.2s_infinite]" />
    </div>
  );
}
