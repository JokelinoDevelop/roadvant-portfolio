import type { ReactNode } from "react";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import { getInitials } from "@/utils/get-initials";

type RecordHeaderProps = {
  /** Shown as initials in the navy mark, unless `mark` replaces it. */
  name: string;
  /** A logo in place of the initials, e.g. an organization's. */
  mark?: ReactNode;
  /** The small line above the name: status chips, "Live". */
  meta?: ReactNode;
  /** The line under the name: phone and email, "customer since …". */
  subtitle?: ReactNode;
  /**
   * For a long name with a sentence under it, e.g. a load's lane: the
   * actions drop under the name sooner, so the name keeps its line.
   */
  wide?: boolean;
  /** Right-aligned buttons; the main one last. */
  actions?: ReactNode;
  /** Headline numbers in the same card, under a hairline: `KpiTiles`. */
  stats?: ReactNode;
  /**
   * The page's views along the card's bottom edge, e.g. Overview and Loads:
   * a `TabsList` of the `page` variant. They belong to the record, so they
   * sit with its name, and stay put whichever view is open.
   */
  tabs?: ReactNode;
};

/**
 * The white card heading a driver's, customer's or carrier's page: the navy
 * mark with their initials, status, name, how to reach them and the page's
 * actions, with their numbers underneath.
 */
export function RecordHeader({
  name,
  mark,
  meta,
  subtitle,
  wide = false,
  actions,
  stats,
  tabs,
}: RecordHeaderProps) {
  return (
    // Never squeezed by a page that fits the window: the list below gives way.
    <section className="bg-card text-card-foreground shadow-card shrink-0 overflow-hidden rounded-2xl border">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-4 px-6 py-6">
        {mark ?? (
          <Avatar shape="record">
            <AvatarFallback>{getInitials(name)}</AvatarFallback>
          </Avatar>
        )}
        <div
          className={cn(
            "grid min-w-0 gap-1",
            // Never wider than the row beside the mark, so the two stay together.
            wide
              ? "flex-[1_1_min(30rem,calc(100%-4.5rem))]"
              : "flex-[1_1_16rem]"
          )}
        >
          {meta ? (
            <div className="flex min-h-5 flex-wrap items-center gap-2">
              {meta}
            </div>
          ) : null}
          <h1 className="text-2xl leading-tight font-semibold tracking-tight wrap-break-word">
            {name}
          </h1>
          {subtitle ? (
            <p className="text-muted-foreground text-control wrap-anywhere">
              {subtitle}
            </p>
          ) : null}
        </div>
        {actions ? (
          <div className="flex flex-wrap items-center gap-2">{actions}</div>
        ) : null}
      </div>
      {stats ? <div className="border-t">{stats}</div> : null}
      {tabs ? <div className="border-t px-3">{tabs}</div> : null}
    </section>
  );
}
