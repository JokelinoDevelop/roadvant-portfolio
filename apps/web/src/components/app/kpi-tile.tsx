import { useState } from "react";
import type { ReactNode } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/** Colours the number and the icon chip; time states keep their meaning. */
export type KpiTileTone = "neutral" | "on-time" | "at-risk" | "late" | "accent";

const valueClasses: Record<KpiTileTone, string> = {
  neutral: "",
  "on-time": "",
  "at-risk": "text-warning-text",
  late: "text-destructive-text",
  accent: "text-primary-text",
};

const iconClasses: Record<KpiTileTone, string> = {
  neutral: "bg-accent text-foreground/80",
  "on-time": "bg-success-soft text-success-text",
  "at-risk": "bg-warning-soft text-warning-text",
  late: "bg-destructive-soft text-destructive-text",
  accent: "bg-info-soft text-info",
};

type KpiTileProps = {
  label: string;
  value: ReactNode;
  /** One line of context under the number, or a link that acts on it. */
  detail?: ReactNode;
  /** A small mark beside the label, tinted by `tone`. */
  icon?: ReactNode;
  /** Draws a day-progress ring beside the label instead of an icon. */
  progress?: { done: number; total: number };
  /**
   * Makes the whole tile a switch, e.g. for the figure a chart draws. The
   * selected tile carries a rule along its bottom edge.
   */
  selection?: { selected: boolean; onSelect: () => void };
  tone?: KpiTileTone;
  loading?: boolean;
  /** Placement in the parent grid, e.g. a column span. */
  className?: string;
};

/**
 * A headline number: label with an icon or progress ring, the number, one
 * line of context. Render inside a `<dl>`, or inside `KpiTiles` to share one
 * card with dividers.
 */
export function KpiTile({
  label,
  value,
  detail,
  icon,
  progress,
  selection,
  tone = "neutral",
  loading = false,
  className,
}: KpiTileProps) {
  const zero = value === 0;
  // A number that replaces its skeleton fades in; one that came with the
  // page is simply there.
  const [arrivedLoading] = useState(loading);

  return (
    <div
      className={cn(
        "bg-card shadow-card flex flex-col gap-2 rounded-xl border px-5 py-4",
        "in-data-[slot=kpi-tiles]:rounded-none in-data-[slot=kpi-tiles]:border-0 in-data-[slot=kpi-tiles]:shadow-none",
        selection &&
          "hover:bg-wash has-focus-visible:ring-ring/40 relative transition-colors has-focus-visible:ring-2 has-focus-visible:ring-inset",
        className
      )}
    >
      <dt className="text-muted-foreground text-control flex min-h-7 items-center justify-between gap-2 font-medium">
        {selection ? (
          // Stretched over the tile, so the number and its note click too.
          <button
            aria-pressed={selection.selected}
            className="aria-pressed:text-foreground text-left outline-none after:absolute after:inset-0"
            onClick={selection.onSelect}
            type="button"
          >
            {label}
          </button>
        ) : (
          label
        )}
        {progress ? <DayProgressRing {...progress} /> : null}
        {!progress && icon ? (
          <span
            aria-hidden="true"
            className={cn(
              "flex size-7 shrink-0 items-center justify-center rounded-md shadow-[inset_0_0_0_1px_var(--border-soft)] [&_svg]:size-[15px]",
              iconClasses[tone]
            )}
          >
            {icon}
          </span>
        ) : null}
      </dt>
      <dd className="flex flex-col gap-2">
        {loading ? (
          <>
            <Skeleton className="h-9 w-16" />
            <Skeleton className="h-3.5 w-32" />
          </>
        ) : (
          <div
            className={cn(
              "flex flex-col gap-2",
              arrivedLoading && "motion-safe:animate-fade-in"
            )}
          >
            <span
              className={cn(
                "text-4xl leading-none font-medium tracking-[-0.045em] tabular-nums",
                zero ? "text-subtle-foreground" : valueClasses[tone]
              )}
            >
              {value}
            </span>
            {detail ? (
              <span className="text-muted-foreground text-meta">{detail}</span>
            ) : null}
          </div>
        )}
      </dd>
      {selection?.selected ? (
        <span
          aria-hidden="true"
          className="bg-info motion-safe:animate-grow-x absolute inset-x-0 bottom-0 h-0.5"
        />
      ) : null}
    </div>
  );
}

/**
 * How many tiles a wide card holds in one row. Narrower, six fall into rows
 * of three, then two, so a row is never left with one tile; four and five
 * keep rows of two until they fit on one row.
 */
const columnClasses = {
  4: "@3xl:grid-cols-4",
  // The fifth tile spans a row of two until all five fit.
  5: "[&>:last-child]:col-span-2 @3xl:grid-cols-5 @3xl:[&>:last-child]:col-span-1",
  6: "@2xl:grid-cols-3 @5xl:grid-cols-6",
} as const;

type KpiTilesProps = {
  children: ReactNode;
  /** The number of tiles, which sets the rows; the board has six. */
  columns?: keyof typeof columnClasses;
  /** Under the tiles in the same card, e.g. a stage bar. */
  footer?: ReactNode;
  className?: string;
};

/** Tiles in one card, divided by hairlines. */
export function KpiTiles({
  children,
  columns = 6,
  footer,
  className,
}: KpiTilesProps) {
  const tiles = (
    <dl
      className={cn(
        // The gap shows the hairline colour between tiles in any arrangement.
        "bg-border-soft grid grid-cols-2 gap-px",
        columnClasses[columns],
        footer ? "border-border-soft border-b" : undefined
      )}
      data-slot="kpi-tiles"
    >
      {children}
    </dl>
  );

  return (
    <div
      className={cn(
        "bg-card shadow-card @container overflow-hidden rounded-2xl border",
        className
      )}
    >
      {tiles}
      {footer ? <div className="px-5 pt-4 pb-4">{footer}</div> : null}
    </div>
  );
}

type DayProgressRingProps = { done: number; total: number };

/** How much of today's work is done, e.g. 2 of 6 pickups. */
function DayProgressRing({ done, total }: DayProgressRingProps) {
  const radius = 12;
  const circumference = 2 * Math.PI * radius;
  const share = total === 0 ? 0 : Math.min(done / total, 1);

  return (
    <svg
      aria-label={`${done} of ${total} done`}
      className="size-8 shrink-0 -rotate-90"
      role="img"
      viewBox="0 0 32 32"
    >
      <circle
        className="stroke-track"
        cx="16"
        cy="16"
        fill="none"
        r={radius}
        strokeWidth="3"
      />
      <circle
        className="stroke-foreground transition-[stroke-dasharray] duration-500 ease-out"
        cx="16"
        cy="16"
        fill="none"
        r={radius}
        strokeDasharray={`${share * circumference} ${circumference}`}
        strokeLinecap="round"
        strokeWidth="3"
      />
    </svg>
  );
}
