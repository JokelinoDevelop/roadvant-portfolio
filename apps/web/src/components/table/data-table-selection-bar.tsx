import type { Table } from "@tanstack/react-table";
import { X } from "lucide-react";
import { useEffect, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { useSidebar } from "@/components/ui/sidebar";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

type DataTableSelectionBarProps<TData> = {
  table: Table<TData>;
  /** Singular noun for one row — pluralized with a trailing `s` for the count. */
  noun: string;
  /** Actions for the selection, rendered between the count and the dismiss button. */
  children: ReactNode;
};

/**
 * Floating bar that rises once rows are selected and carries the bulk actions
 * for them.
 *
 * It is `fixed` rather than `sticky` on purpose: `Card` sets `overflow-hidden`,
 * which turns it into a clipping container and leaves a sticky descendant
 * pinned to the bottom of the card instead of the viewport. A fixed element
 * resolves against the viewport, so no ancestor's overflow can trap it.
 *
 * That does mean the viewport, not the content, is what it centres on — hence
 * the sidebar offset below. It is the one thing here that assumes the app
 * shell, and it is why this reads `useSidebar` at all.
 */
export function DataTableSelectionBar<TData>({
  children,
  noun,
  table,
}: DataTableSelectionBarProps<TData>) {
  const { isMobile, state } = useSidebar();

  const selectedCount = table.getSelectedRowModel().rows.length;
  const hasSelection = selectedCount > 0;

  // Start the bar where the content column starts, so it centres over the table
  // instead of the window. Matches the sidebar's own collapse transition.
  let sidebarOffset = "var(--sidebar-width)";

  if (isMobile) {
    sidebarOffset = "0px";
  } else if (state === "collapsed") {
    sidebarOffset = "var(--sidebar-width-icon)";
  }

  useEffect(() => {
    if (!hasSelection) {
      return;
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape" || event.defaultPrevented) {
        return;
      }

      // A dialog launched from the bar owns Escape while it is open —
      // dismissing it must not also discard the rows it was about to act on.
      if (document.querySelector("[role=dialog], [role=alertdialog]")) {
        return;
      }

      table.resetRowSelection();
    }

    window.addEventListener("keydown", handleKeyDown);

    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [hasSelection, table]);

  if (!hasSelection) {
    return null;
  }

  return (
    // The wrapper spans the viewport to centre the bar, so it must not swallow
    // clicks meant for the table underneath it.
    <div
      className="pointer-events-none fixed right-0 bottom-6 z-50 flex justify-center px-4 transition-[left] duration-200 ease-linear"
      style={{ left: sidebarOffset }}
    >
      <div className="bg-popover/95 text-popover-foreground animate-in fade-in-0 slide-in-from-bottom-4 pointer-events-auto flex items-center gap-2 rounded-full border py-2 pr-2 pl-4 shadow-lg backdrop-blur-sm duration-200">
        <span className="text-sm whitespace-nowrap">
          <span className="font-medium tabular-nums">{selectedCount}</span>{" "}
          <span className="text-muted-foreground">
            {noun}
            {selectedCount === 1 ? "" : "s"} selected
          </span>
        </span>

        {/* No height: `Separator` stretches vertical rules to the flex line.
            Pinning one to `h-5` makes its cross size definite, at which point
            `align-self: stretch` degrades to `flex-start` and it hangs off the
            top of the row. */}
        <Separator orientation="vertical" />

        {children}

        {/* No height: `Separator` stretches vertical rules to the flex line.
            Pinning one to `h-5` makes its cross size definite, at which point
            `align-self: stretch` degrades to `flex-start` and it hangs off the
            top of the row. */}
        <Separator orientation="vertical" />

        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                aria-label="Clear selection"
                className="rounded-full"
                onClick={() => table.resetRowSelection()}
                size="icon-sm"
                variant="ghost"
              >
                <X />
              </Button>
            }
          />
          <TooltipContent>Clear selection (Esc)</TooltipContent>
        </Tooltip>
      </div>
    </div>
  );
}
