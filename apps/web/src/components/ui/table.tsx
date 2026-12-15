import * as React from "react";

import { cn } from "@/lib/utils";

type TableProps = React.ComponentProps<"table"> & {
  /** `comfortable` fits two lines per row (64px); `compact` one line (46px). */
  density?: "comfortable" | "compact";
  /**
   * From `md` up, the header row stays under the app's 54px top bar while
   * the page scrolls, or at the top of a nearer scroller that sets
   * `--table-sticky-top` (a list card sets it to 0). The container clips instead of scrolling sideways
   * there, since a scrolling ancestor would hold the header in place; below
   * `md` it scrolls as usual and the header moves with the rows. Every
   * ancestor up to the page's scroller must clip, not scroll, too.
   */
  stickyHeader?: boolean;
};

function Table({
  className,
  density = "compact",
  stickyHeader = false,
  ...props
}: TableProps) {
  return (
    <div
      data-slot="table-container"
      className={cn(
        "relative w-full overflow-x-auto",
        stickyHeader && "md:overflow-x-clip"
      )}
    >
      <table
        data-slot="table"
        data-density={density}
        data-sticky-header={stickyHeader || undefined}
        className={cn("group/table w-full caption-bottom text-sm", className)}
        {...props}
      />
    </div>
  );
}

function TableHeader({ className, ...props }: React.ComponentProps<"thead">) {
  return (
    <thead
      data-slot="table-header"
      className={cn(
        "bg-wash [&_tr]:border-border [&_tr]:border-b",
        // Collapsed borders scroll away from a stuck header; a shadow stays.
        "group-data-sticky-header/table:md:sticky group-data-sticky-header/table:md:top-(--table-sticky-top,54px) group-data-sticky-header/table:md:z-15 group-data-sticky-header/table:md:shadow-[inset_0_-1px_0_var(--border)]",
        className
      )}
      {...props}
    />
  );
}

function TableBody({ className, ...props }: React.ComponentProps<"tbody">) {
  return (
    <tbody
      data-slot="table-body"
      className={cn("[&_tr:last-child]:border-0", className)}
      {...props}
    />
  );
}

function TableFooter({ className, ...props }: React.ComponentProps<"tfoot">) {
  return (
    <tfoot
      data-slot="table-footer"
      className={cn(
        "bg-wash border-t font-medium [&>tr]:last:border-b-0",
        className
      )}
      {...props}
    />
  );
}

function TableRow({ className, ...props }: React.ComponentProps<"tr">) {
  return (
    <tr
      data-slot="table-row"
      className={cn(
        "group/row in-[tbody]:hover:bg-muted has-aria-expanded:bg-muted data-[state=selected]:bg-selected aria-selected:bg-selected border-border-soft relative border-b transition-colors duration-100 aria-selected:[&>td:first-child]:shadow-[inset_3px_0_0_var(--info)] data-[state=selected]:[&>td:first-child]:shadow-[inset_3px_0_0_var(--info)]",
        className
      )}
      {...props}
    />
  );
}

function TableHead({ className, ...props }: React.ComponentProps<"th">) {
  return (
    <th
      data-slot="table-head"
      className={cn(
        "text-muted-foreground text-caps h-[38px] px-2 text-left align-middle font-medium whitespace-nowrap uppercase first:pl-5 last:pr-5",
        className
      )}
      {...props}
    />
  );
}

function TableCell({ className, ...props }: React.ComponentProps<"td">) {
  return (
    <td
      data-slot="table-cell"
      className={cn(
        "h-[46px] px-2 py-1.5 align-middle whitespace-nowrap group-data-[density=comfortable]/table:h-16 group-data-[density=compact]/table:py-0.5 first:pl-5 last:pr-5",
        className
      )}
      {...props}
    />
  );
}

function TableCaption({
  className,
  ...props
}: React.ComponentProps<"caption">) {
  return (
    <caption
      data-slot="table-caption"
      className={cn("text-muted-foreground mt-4 text-sm", className)}
      {...props}
    />
  );
}

type TableGroupRowProps = React.ComponentProps<"tr"> & {
  /** Spans the whole table; pass the column count. */
  colSpan: number;
};

/** A section header inside the body, e.g. "Needs attention 3". */
function TableGroupRow({
  className,
  colSpan,
  children,
  ...props
}: TableGroupRowProps) {
  return (
    <tr
      data-slot="table-group-row"
      className={cn("bg-wash border-border-soft border-b", className)}
      {...props}
    >
      <th
        className="text-meta h-10 px-[22px] text-left align-middle font-semibold"
        colSpan={colSpan}
        scope="colgroup"
      >
        <span className="flex items-center gap-2">{children}</span>
      </th>
    </tr>
  );
}

export {
  Table,
  TableGroupRow,
  TableHeader,
  TableBody,
  TableFooter,
  TableHead,
  TableRow,
  TableCell,
  TableCaption,
};
