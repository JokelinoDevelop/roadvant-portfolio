import { useState } from "react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";

import { filterPanelWidth, isToggleField } from "./filter-field";
import type { FilterField } from "./filter-field";
import { FilterFieldPanel } from "./filter-options";

type FilterChipProps = {
  field: FilterField;
  /** The chosen value, as the chip shows it; a toggle field has none. */
  value?: ReactNode;
  onRemove: () => void;
};

/**
 * An applied filter, read as a sentence: `Carrier is Acme ×`, or just
 * `Needs attention ×` for a toggle. The value reopens that field's choices;
 * × drops the filter.
 */
export function FilterChip({ field, value, onRemove }: FilterChipProps) {
  const [open, setOpen] = useState(false);

  return (
    <span className="bg-background inline-flex h-6 max-w-72 items-stretch overflow-hidden rounded-md border text-xs">
      <span className="text-foreground flex items-center gap-1.5 px-2 [&_svg]:size-3.5 [&_svg]:shrink-0">
        {field.icon}
        {field.label}
      </span>
      {isToggleField(field) ? null : (
        <>
          <span className="text-muted-foreground flex items-center border-l px-2">
            is
          </span>
          <Popover onOpenChange={setOpen} open={open}>
            <PopoverTrigger
              aria-label={`Change ${field.label.toLowerCase()} filter`}
              className="text-foreground hover:bg-muted focus-visible:ring-ring flex min-w-0 items-center gap-1.5 border-l px-2 font-medium outline-none focus-visible:ring-2 focus-visible:ring-inset"
              type="button"
            >
              <span className="truncate">{value}</span>
            </PopoverTrigger>
            <PopoverContent
              align="start"
              className={cn("gap-0 p-0", filterPanelWidth(field))}
            >
              {open ? (
                <FilterFieldPanel field={field} onDone={() => setOpen(false)} />
              ) : null}
            </PopoverContent>
          </Popover>
        </>
      )}
      <button
        aria-label={`Remove ${field.label.toLowerCase()} filter`}
        className="text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-ring flex w-6 items-center justify-center border-l outline-none focus-visible:ring-2 focus-visible:ring-inset"
        onClick={onRemove}
        type="button"
      >
        <span aria-hidden="true" className="text-sm leading-none">
          ×
        </span>
      </button>
    </span>
  );
}

type ActiveFiltersBarProps = {
  /** The applied filters' chips. */
  children: ReactNode;
  /** Drops every filter at once. */
  onClear: () => void;
};

/** The applied filters under a list's view bar, in a row only while any apply. */
export function ActiveFiltersBar({ children, onClear }: ActiveFiltersBarProps) {
  return (
    <div
      aria-label="Applied filters"
      className="flex shrink-0 flex-wrap items-center gap-1.5 border-b px-3 py-1.5"
      role="group"
    >
      {children}
      <Button onClick={onClear} size="xs" variant="ghost">
        Clear
      </Button>
    </div>
  );
}
