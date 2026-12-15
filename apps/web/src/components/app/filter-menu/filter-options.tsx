import { Command as CommandPrimitive } from "cmdk";
import { Check } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import type { ComponentProps, ReactNode } from "react";

import { cn } from "@/lib/utils";

import type { FilterContentField, FilterOptionsField } from "./filter-field";

type FilterFieldPanelProps = {
  field: FilterOptionsField | FilterContentField;
  onDone: () => void;
  /** Steps back out of the panel: Escape, ← or Backspace on an empty search. */
  onBack?: () => void;
};

/**
 * A field's values in their own popover: a searchable list, or the field's
 * own control such as a calendar.
 */
export function FilterFieldPanel({
  field,
  onDone,
  onBack,
}: FilterFieldPanelProps) {
  const [query, setQuery] = useState("");
  const [highlighted, setHighlighted] = useState("");
  const listRef = useRef<HTMLDivElement>(null);

  useHighlightFirstOption(listRef, setHighlighted);

  if ("renderContent" in field) {
    return <div className="p-1">{field.renderContent({ onDone })}</div>;
  }

  return (
    <CommandPrimitive
      className="flex flex-col"
      loop
      onKeyDown={(event) => {
        const input = event.target;

        const atStart =
          input instanceof HTMLInputElement &&
          input.selectionStart === 0 &&
          input.selectionEnd === 0;

        // ← steps back only from the start of the search, like Backspace
        // only on an empty one, so editing the search never closes it.
        const stepsBack =
          (event.key === "ArrowLeft" && atStart) ||
          (event.key === "Backspace" && query === "");

        if (onBack && stepsBack) {
          event.preventDefault();
          onBack();
        }
      }}
      onValueChange={setHighlighted}
      shouldFilter={false}
      value={highlighted}
    >
      <div className="flex h-9 items-center border-b px-3">
        <CommandPrimitive.Input
          aria-label={`Filter ${field.label.toLowerCase()}`}
          className="placeholder:text-subtle-foreground min-w-0 flex-1 bg-transparent text-sm outline-none"
          onValueChange={setQuery}
          placeholder="Filter…"
          value={query}
        />
      </div>
      <CommandPrimitive.List
        className="no-scrollbar max-h-72 scroll-py-1 overflow-y-auto p-1"
        ref={listRef}
      >
        {field.renderOptions({ onDone, query })}
      </CommandPrimitive.List>
    </CommandPrimitive>
  );
}

/**
 * Keeps the first option highlighted whenever none is, so Enter picks it.
 * Options can arrive after the search (a server lookup), which cmdk does not
 * highlight on its own, so the list is watched rather than the search.
 */
function useHighlightFirstOption(
  listRef: RefObject<HTMLDivElement | null>,
  highlight: (value: string) => void
) {
  useEffect(() => {
    const list = listRef.current;

    if (!list) {
      return;
    }

    const highlightFirst = () => {
      if (list.querySelector("[cmdk-item][data-selected='true']")) {
        return;
      }

      const first = list.querySelector<HTMLElement>(
        "[cmdk-item]:not([data-disabled='true'])"
      );

      if (first?.dataset.value) {
        highlight(first.dataset.value);
      }
    };

    const observer = new MutationObserver(highlightFirst);

    highlightFirst();
    observer.observe(list, { childList: true, subtree: true });

    return () => observer.disconnect();
  }, [highlight, listRef]);
}

type FilterOptionProps = {
  value: string;
  label: string;
  icon?: ReactNode;
  /** The value currently applied. */
  checked?: boolean;
  /** A count beside the label, e.g. how many rows the value keeps. */
  count?: number;
  onSelect: () => void;
};

/** One choice inside a field, ticked while applied. */
export function FilterOption({
  value,
  label,
  icon,
  checked = false,
  count,
  onSelect,
}: FilterOptionProps) {
  return (
    <FilterMenuItem aria-checked={checked} onSelect={onSelect} value={value}>
      {icon}
      <span className="flex-1 truncate">{label}</span>
      {count === undefined ? null : (
        <span className="text-subtle-foreground text-xs tabular-nums">
          {count}
        </span>
      )}
      <Check className={cn("text-foreground", !checked && "invisible")} />
    </FilterMenuItem>
  );
}

/** Loading, empty or hint text in place of a field's choices. */
export function FilterOptionsMessage({ children }: { children: ReactNode }) {
  return (
    <div className="text-muted-foreground px-2 py-5 text-center text-sm">
      {children}
    </div>
  );
}

type FilterMenuItemProps = ComponentProps<typeof CommandPrimitive.Item>;

/** A row in the filter menus, highlighted by pointer or arrow keys alike. */
export function FilterMenuItem({ className, ...props }: FilterMenuItemProps) {
  return (
    <CommandPrimitive.Item
      className={cn(
        "data-[selected=true]:bg-muted text-foreground flex h-8 cursor-default items-center gap-2 rounded-md px-2 text-sm outline-none select-none [&_svg]:size-4 [&_svg]:shrink-0",
        className
      )}
      {...props}
    />
  );
}
