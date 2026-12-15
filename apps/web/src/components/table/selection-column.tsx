import type { ColumnDef } from "@tanstack/react-table";

import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * Leading checkbox column, shared by every table that supports bulk actions.
 *
 * `w-8` is the exact width of the cell's left padding plus the checkbox, and
 * `pr-0` drops the right padding — so the only thing between the checkbox and
 * the first data column is that column's own padding.
 */
export function selectionColumn<TData>(): ColumnDef<TData> {
  return {
    cell: ({ row }) => (
      <Checkbox
        aria-label="Select row"
        checked={row.getIsSelected()}
        onCheckedChange={(value) => row.toggleSelected(!!value)}
      />
    ),
    enableHiding: false,
    enableSorting: false,
    header: ({ table }) => (
      <Checkbox
        aria-label="Select all"
        checked={table.getIsAllPageRowsSelected()}
        indeterminate={
          !table.getIsAllPageRowsSelected() && table.getIsSomePageRowsSelected()
        }
        onCheckedChange={(value) => table.toggleAllPageRowsSelected(!!value)}
      />
    ),
    id: "select",
    meta: {
      className: "w-8 pr-0",
      skeleton: <Skeleton className="size-4 rounded-sm" />,
    },
  };
}
