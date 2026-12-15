import { Skeleton } from "@/components/ui/skeleton";
import { formatMiles, formatMinutes } from "@/lib/metric-format";

import type { AnalyticsReport } from "../analytics.types";
import type { AnalyticsMetric } from "../shared/analytics-search";
import { LoadsChart } from "./loads-chart";
import { OnTimeChart } from "./on-time-chart";
import { formatBucket } from "./trend-format";

type AnalyticsSummary = AnalyticsReport["summary"];

type AnalyticsTrend = AnalyticsReport["trend"];

type AnalyticsTrendChartProps = {
  /** The headline figure to draw, chosen from the tiles above. */
  metric: AnalyticsMetric;
  /** Undefined while the first report loads. */
  summary: AnalyticsSummary | undefined;
  trend: AnalyticsTrend | undefined;
  /** The range's first day (YYYY-MM-DD). */
  rangeFrom: string;
};

const titles: Record<AnalyticsMetric, string> = {
  loads: "Completed loads",
  pickup_on_time: "Pickups on time",
  dropoff_on_time: "Drop-offs on time",
};

/** The busiest bucket, then what the range's other loads are doing. */
function loadsNote(summary: AnalyticsSummary, trend: AnalyticsTrend) {
  let busiest: AnalyticsTrend["points"][number] | undefined;

  for (const point of trend.points) {
    if (point.completed > (busiest?.completed ?? 0)) {
      busiest = point;
    }
  }

  return [
    busiest
      ? `Busiest ${formatBucket(busiest.bucketStart, trend.granularity)} with ${busiest.completed}`
      : null,
    `${summary.deliveries.cancelled} cancelled`,
    `${summary.deliveries.active} active now`,
    summary.plannedMiles > 0
      ? `${formatMiles(summary.plannedMiles)} planned`
      : null,
  ]
    .filter((part) => part !== null)
    .join(" · ");
}

/** "118 of 123 on time", the stops nothing could be measured for, and the wait. */
function onTimeNote({ onTime, dwell }: AnalyticsSummary["pickup"]) {
  return [
    `${onTime.onTime} of ${onTime.onTime + onTime.late} on time`,
    onTime.noData > 0 ? `${onTime.noData} not measured` : null,
    dwell.averageMinutes === null
      ? null
      : `${formatMinutes(dwell.averageMinutes)} on site on average`,
  ]
    .filter((part) => part !== null)
    .join(" · ");
}

function trendNote(
  metric: AnalyticsMetric,
  summary: AnalyticsSummary,
  trend: AnalyticsTrend
) {
  if (metric === "loads") {
    return loadsNote(summary, trend);
  }

  return onTimeNote(
    metric === "pickup_on_time" ? summary.pickup : summary.dropoff
  );
}

/**
 * The chosen headline figure across the range, with a line of detail about
 * it. One chart at a time: the tiles above switch what it draws. It takes
 * the height its panel has left.
 */
export function AnalyticsTrendChart({
  metric,
  summary,
  trend: reportTrend,
  rangeFrom,
}: AnalyticsTrendChartProps) {
  // A week that began before the range is labelled from the range's first
  // day: the chart never names a date outside what was asked for.
  const trend = reportTrend && {
    ...reportTrend,
    points: reportTrend.points.map((point) =>
      point.bucketStart < rangeFrom
        ? { ...point, bucketStart: rangeFrom }
        : point
    ),
  };

  const bucket = trend?.granularity === "week" ? "week" : "day";

  return (
    <section
      aria-label="Trend"
      className="flex min-h-0 min-w-0 flex-1 flex-col gap-3 px-5 pt-4 pb-4"
    >
      <div className="grid gap-0.5">
        <h2 className="text-base font-semibold">{`${titles[metric]} per ${bucket}`}</h2>
        {summary && trend ? (
          <p className="text-muted-foreground text-meta">
            {trendNote(metric, summary, trend)}
          </p>
        ) : null}
      </div>
      {summary && trend ? (
        <TrendChart metric={metric} summary={summary} trend={trend} />
      ) : (
        <Skeleton className="h-72 w-full lg:h-auto lg:flex-1" />
      )}
    </section>
  );
}

type TrendChartProps = {
  metric: AnalyticsMetric;
  summary: AnalyticsSummary;
  trend: AnalyticsTrend;
};

function TrendChart({ metric, summary, trend }: TrendChartProps) {
  if (metric === "loads") {
    return <LoadsChart trend={trend} />;
  }

  return (
    <OnTimeChart
      previous={summary.previous}
      stopType={metric === "pickup_on_time" ? "pickup" : "dropoff"}
      trend={trend}
    />
  );
}
