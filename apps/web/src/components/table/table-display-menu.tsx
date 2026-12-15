import type { Table } from "@tanstack/react-table";

import { DisplayMenu } from "@/components/app/display-menu";
import type {
  DisplayDensity,
  DisplayOrdering,
  DisplayProperty,
} from "@/components/app/display-menu";

type TableDisplayMenuProps<TData, TField extends string> = {
  density: DisplayDensity;
  table: Table<TData>;
  /** The list's ordering, when it can be reordered. */
  ordering?: DisplayOrdering<TField> & {
    isDefault: boolean;
    onReset: () => void;
  };
};

/**
 * The Display menu for a data table: its hideable columns as properties,
 * and its ordering when it has one. Reset restores both.
 */
export function TableDisplayMenu<TData, TField extends string>({
  density,
  table,
  ordering,
}: TableDisplayMenuProps<TData, TField>) {
  const properties = tableDisplayProperties(table);
  const allVisible = properties.every(({ visible }) => visible);

  return (
    <DisplayMenu
      density={density}
      isDefault={allVisible && (ordering?.isDefault ?? true)}
      onReset={() => {
        table.resetColumnVisibility();
        ordering?.onReset();
      }}
      ordering={ordering}
      properties={properties}
    />
  );
}

function tableDisplayProperties<TData>(table: Table<TData>): DisplayProperty[] {
  return table
    .getAllColumns()
    .filter((column) => column.accessorFn !== undefined && column.getCanHide())
    .map((column) => ({
      id: column.id,
      label: column.columnDef.meta?.label ?? column.id,
      onToggle: () => column.toggleVisibility(),
      visible: column.getIsVisible(),
    }));
}
