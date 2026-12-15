import type { UseQueryResult } from "@tanstack/react-query";
import { Info } from "lucide-react";
import type { CSSProperties } from "react";

import { DataTableError } from "@/components/table/data-table-error";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useOrganizationTimeZone } from "@/features/organizations/use-organization-time-zone";
import {
  formatDateInZone,
  formatShortDateTimeInZone,
  formatTimeInZone,
} from "@/lib/date-formatting";
import { formatMiles } from "@/lib/distance-format";
import { cn } from "@/lib/utils";

import { formatMinutes } from "./trip-stats-format";
import type { TripSummary } from "./trip-stats-format";

type TripStatsPanelProps = {
  summaryQuery: UseQueryResult<TripSummary>;
};

/**
 * The trip summary for the whole delivery (every session), independent of
 * the session filter and the replay position.
 */
export function TripStatsPanel({ summaryQuery }: TripStatsPanelProps) {
  const summary = summaryQuery.data;

  if (!summary) {
    return summaryQuery.isError ? (
      <DataTableError
        description="Check your connection and try loading the trip summary again."
        error={summaryQuery.error}
        onRetry={() => {
          summaryQuery.refetch();
        }}
        title="Couldn't load the trip summary"
      />
    ) : (
      <Skeleton aria-label="Loading trip summary" className="h-28" />
    );
  }

  return summary.sampleCount === 0 ? (
    <p className="text-muted-foreground text-sm">
      No locations recorded yet, so distance and driving time are unknown.
    </p>
  ) : (
    <TripTotals summary={summary} />
  );
}

type TripTotalsProps = { summary: TripSummary };

/** "once", "3 times": how often the truck stood still for five minutes or more. */
function times(count: number) {
  return count === 1 ? "once" : `${count} times`;
}

/** "Dec 1, 2:57 AM – 6:17 AM", the day said again only when it changes. */
function trackedRange(from: string, until: string, timeZone: string) {
  const sameDay =
    formatDateInZone(from, timeZone) === formatDateInZone(until, timeZone);

  return `${formatShortDateTimeInZone(from, timeZone)} – ${
    sameDay
      ? formatTimeInZone(until, timeZone)
      : formatShortDateTimeInZone(until, timeZone)
  }`;
}

/**
 * The distance as the headline, then the tracked time as one bar split into
 * driving, standing still and, when the phone went quiet, no signal.
 */
function TripTotals({ summary }: TripTotalsProps) {
  const timeZone = useOrganizationTimeZone();

  const parts = [
    {
      key: "driving",
      label: "Driving",
      minutes: summary.drivingMinutes,
      mark: "bg-primary",
    },
    {
      detail: summary.stopPeriodCount > 0 ? times(summary.stopPeriodCount) : "",
      key: "stopped",
      label: "Stopped",
      minutes: summary.stoppedMinutes,
      mark: "bg-mark-off",
    },
    // Said only when the phone went quiet on the road.
    ...(summary.untrackedMinutes > 0
      ? [
          {
            key: "no-signal",
            label: "No signal",
            minutes: summary.untrackedMinutes,
            mark: "bg-warning",
          },
        ]
      : []),
  ];

  return (
    <div className="grid gap-3.5">
      <div className="grid gap-0.5">
        <p className="flex items-baseline gap-1.5">
          <span className="text-2xl font-semibold tracking-tight tabular-nums">
            {formatMiles(summary.distanceMeters)}
          </span>
          <span className="text-muted-foreground text-sm">driven</span>
          <Tooltip>
            <TooltipTrigger
              render={
                <button
                  aria-label="About the distance"
                  className="text-muted-foreground hover:text-foreground focus-visible:ring-ring/40 inline-flex self-center rounded-sm outline-none focus-visible:ring-2"
                  type="button"
                />
              }
            >
              <Info aria-hidden="true" className="size-3.5" />
            </TooltipTrigger>
            <TooltipContent className="max-w-64">
              Measured in straight lines between the locations the driver&apos;s
              phone saved, so the road driven is a little longer.
            </TooltipContent>
          </Tooltip>
        </p>
        {summary.trackedFrom && summary.trackedUntil ? (
          <p className="text-muted-foreground text-xs">
            {trackedRange(summary.trackedFrom, summary.trackedUntil, timeZone)}
          </p>
        ) : null}
      </div>
      <div
        aria-hidden="true"
        className="bg-track flex h-2 gap-0.5 overflow-hidden rounded-full"
      >
        {parts.map((part) =>
          part.minutes > 0 ? (
            <span
              className={cn(
                "h-full min-w-1 grow-(--minutes) basis-0",
                part.mark
              )}
              key={part.key}
              style={
                // SAFETY: React types style keys as CSS properties; a custom property is valid CSS.
                { "--minutes": part.minutes } as CSSProperties
              }
            />
          ) : null
        )}
      </div>
      <dl className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
        {parts.map((part) => (
          <div className="grid gap-0.5" key={part.key}>
            <dt className="text-muted-foreground flex items-center gap-1.5 text-xs">
              <span
                aria-hidden="true"
                className={cn("size-2 rounded-full", part.mark)}
              />
              {part.label}
            </dt>
            <dd className="font-medium tabular-nums">
              {formatMinutes(part.minutes)}
              {part.detail ? (
                <span className="text-muted-foreground font-normal">
                  {" "}
                  · {part.detail}
                </span>
              ) : null}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
