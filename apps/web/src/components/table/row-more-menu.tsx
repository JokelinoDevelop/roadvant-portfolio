import type { ReactNode } from "react";

import { MoreMenuTrigger } from "@/components/app/more-menu-trigger";
import {
  DropdownMenu,
  DropdownMenuContent,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

type RowMoreMenuProps = {
  /** "More actions for Heartland Retail Supply". */
  label: string;
  /** While a write on the row is in flight. */
  disabled?: boolean;
  /** The menu's items. */
  children: ReactNode;
  /** A wider menu, for items longer than the default fits. */
  contentClassName?: string;
};

/**
 * A row's actions behind a labelled "More", for a column of its own so it
 * never covers another control. Quiet until the row is pointed at or
 * focused, always shown on touch, and always in the DOM for keyboards. The
 * table ignores clicks on buttons and portalled menus, so choosing an item
 * never also opens the row.
 */
export function RowMoreMenu({
  label,
  disabled = false,
  children,
  contentClassName,
}: RowMoreMenuProps) {
  return (
    <div className="row-actions flex justify-end">
      <DropdownMenu>
        <MoreMenuTrigger aria-label={label} disabled={disabled} size="xs" />
        <DropdownMenuContent
          align="end"
          className={cn("w-48", contentClassName)}
        >
          {children}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
