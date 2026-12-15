import type { ReactNode } from "react";

type FilterFieldBase = {
  id: string;
  label: string;
  icon: ReactNode;
};

export type FilterOptionsProps = {
  query: string;
  /** Closes the menu once a choice is made. */
  onDone: () => void;
};

/** A field whose values are picked from a searchable list, e.g. Carrier. */
export type FilterOptionsField = FilterFieldBase & {
  /**
   * The field's choices for what has been typed so far. Render
   * `FilterOption`s, and `FilterOptionsMessage` for loading or no match.
   */
  renderOptions: (props: FilterOptionsProps) => ReactNode;
};

/** A field picked with its own control rather than a list, e.g. a date range. */
export type FilterContentField = FilterFieldBase & {
  renderContent: (props: Pick<FilterOptionsProps, "onDone">) => ReactNode;
};

/** A filter with no value to pick, switched on or off, e.g. Needs attention. */
export type FilterToggleField = FilterFieldBase & {
  checked: boolean;
  onToggle: () => void;
  /** A count beside the label, e.g. how many rows the filter keeps. */
  count?: number;
};

/** One thing a list can be filtered by. */
export type FilterField =
  | FilterOptionsField
  | FilterContentField
  | FilterToggleField;

/** Lists share one width; a field's own control sizes its popover. */
export function filterPanelWidth(field: FilterField) {
  return "renderContent" in field ? "w-auto" : "w-64";
}

export function isToggleField(field: FilterField): field is FilterToggleField {
  return "onToggle" in field;
}

/** Whether `label` matches what was typed, ignoring case. */
export function matchesFilterQuery(label: string, query: string) {
  return label.toLowerCase().includes(query.trim().toLowerCase());
}
