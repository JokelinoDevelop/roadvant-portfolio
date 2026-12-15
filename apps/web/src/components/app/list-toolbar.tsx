import type { ReactNode } from "react";

type ListToolbarProps = { children: ReactNode; actions?: ReactNode };

/**
 * A list's filter bar under the top bar, for lists without views: the same
 * 40px strip as the view bar, filters on the left, table options on the right.
 */
export function ListToolbar({ children, actions }: ListToolbarProps) {
  return (
    <div className="bg-background flex min-h-10 shrink-0 flex-wrap items-center gap-2 border-b px-3 py-1.5">
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        {children}
      </div>
      {actions ? (
        <div className="ml-auto flex shrink-0 items-center gap-2">
          {actions}
        </div>
      ) : null}
    </div>
  );
}
