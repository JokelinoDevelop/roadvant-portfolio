import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

type ViewBarItem<T extends string> = {
  value: T;
  label: string;
  count?: number;
};

type ViewBarProps<T extends string> = {
  label: string;
  /** None is selected while a filter, not a view, scopes the list. */
  value: T | undefined;
  items: ViewBarItem<T>[];
  onValueChange: (value: T) => void;
  /** Right-aligned controls: search, filters, layout switch. */
  children?: ReactNode;
};

/** The 40px bar under a list page's top bar: views with counts, then controls. */
export function ViewBar<T extends string>({
  label,
  value,
  items,
  onValueChange,
  children,
}: ViewBarProps<T>) {
  return (
    <div className="bg-background sticky top-11 z-10 flex h-10 shrink-0 items-center gap-2 border-b px-3">
      <div
        aria-label={label}
        className="no-scrollbar flex min-w-0 items-center gap-0.5 overflow-x-auto"
        role="group"
      >
        {items.map((item) => {
          const isSelected = item.value === value;

          return (
            <button
              aria-pressed={isSelected}
              className={cn(
                "text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-ring inline-flex h-6.5 shrink-0 items-center gap-1.5 rounded-md px-2 font-medium transition-colors duration-150 focus-visible:outline-2",
                isSelected && "bg-sidebar-hover text-foreground"
              )}
              key={item.value}
              onClick={() => onValueChange(item.value)}
              type="button"
            >
              {item.label}{" "}
              {item.count === undefined ? null : (
                <span className="text-subtle-foreground font-normal tabular-nums">
                  {item.count}
                </span>
              )}
            </button>
          );
        })}
      </div>
      {children ? (
        <div className="ml-auto flex shrink-0 items-center justify-end gap-2">
          {children}
        </div>
      ) : null}
    </div>
  );
}
