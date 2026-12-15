import type { ReactNode } from "react";

import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsCount, TabsList, TabsTrigger } from "@/components/ui/tabs";

/**
 * A list page that is exactly the window on a wide screen, so its card
 * scrolls instead of the page: `page` on the page's root, `body` on the
 * padded column under the top bar. A window too short for a useful list
 * lets the page scroll again.
 */
export const listPageClasses = {
  body: "flex min-h-0 flex-1 flex-col gap-4 px-4 pt-5 pb-8 md:px-6 lg:pb-5",
  page: "bg-muted flex min-h-full flex-col lg:h-full lg:min-h-[36rem]",
};

type ListCardProps = {
  "aria-label": string;
  /** The row above the table, e.g. `ListCardTabs`. */
  header?: ReactNode;
  /** A row of its own under the header that stays put, e.g. applied filters. */
  subheader?: ReactNode;
  /** The table, or a message in its place. */
  children: ReactNode;
  /** Under the table, e.g. the pagination. */
  footer?: ReactNode;
};

/**
 * The white card a list page's table sits in, as tall as its rows. On a
 * page that fits the window (see `listPageClasses`) it stops at the window's
 * edge: its header and footer stay put and the table scrolls between them,
 * so the pagination is always in reach and a short list leaves no empty card.
 */
export function ListCard({
  "aria-label": ariaLabel,
  header,
  subheader,
  children,
  footer,
}: ListCardProps) {
  return (
    <section
      aria-label={ariaLabel}
      className="bg-card text-card-foreground shadow-card flex min-w-0 flex-col overflow-clip rounded-2xl border lg:min-h-0"
    >
      {header ? (
        <div className="flex min-w-0 shrink-0 items-center gap-3 border-b px-5">
          {header}
        </div>
      ) : null}
      {subheader}
      {/* The table's header sticks to this area's top, not under the top bar. */}
      <ScrollArea viewportClassName="[--table-sticky-top:0px]">
        {children}
      </ScrollArea>
      {footer ? (
        <footer className="shrink-0 border-t px-5">{footer}</footer>
      ) : null}
    </section>
  );
}

type ListCardTabItem<T extends string> = {
  value: T;
  label: string;
  /** Shown once known, e.g. the selected view's total. */
  count?: number;
};

type ListCardTabsProps<T extends string> = {
  label: string;
  /** The open tab; null when the list shows something no tab names. */
  value: T | null;
  items: ListCardTabItem<T>[];
  onValueChange: (value: T) => void;
};

/** A list's views as underlined tabs in its card: "Active 4", "Archived". */
export function ListCardTabs<T extends string>({
  label,
  value,
  items,
  onValueChange,
}: ListCardTabsProps<T>) {
  return (
    <Tabs value={value}>
      <TabsList aria-label={label} variant="line">
        {items.map((item) => (
          <TabsTrigger
            key={item.value}
            onClick={() => onValueChange(item.value)}
            value={item.value}
          >
            {item.label}{" "}
            {item.count === undefined ? null : (
              <TabsCount>{item.count}</TabsCount>
            )}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  );
}
