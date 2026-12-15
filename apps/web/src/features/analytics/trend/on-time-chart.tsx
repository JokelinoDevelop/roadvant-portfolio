import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import type { AnalyticsReport } from "../analytics.types";
import { rangeDays } from "../shared/period-change";
import { TREND_AXIS_WIDTH, trendAxisProps } from "./trend-axis";
import { TrendChartFrame } from "./trend-chart-frame";
import { formatBucketTick } from "./trend-format";
import { TrendLegend, TrendTooltip } from "./trend-tooltip";

type OnTimeChartProps = {
  trend: AnalyticsReport["trend"];
  stopType: "pickup" | "dropoff";
  /** The range before, whose rate is drawn as a level to compare with. */
  previous: AnalyticsReport["summary"]["previous"];
};

const lines = {
  pickup: { key: "pickupOnTimePercent", label: "Pickups on time" },
  dropoff: { key: "dropoffOnTimePercent", label: "Drop-offs on time" },
} as const;

const LINE_COLOR = "var(--chart-1)";
const PREVIOUS_COLOR = "var(--subtle-foreground)";

/**
 * One stop type's on-time rate per bucket on a 0–100% axis. A rate is drawn
 * only for buckets with measured stops: the line joins those and skips
 * buckets without data rather than dropping to a misleading 0%. The report
 * carries the range before as one rate, not per bucket, so it is a level.
 */
export function OnTimeChart({ trend, stopType, previous }: OnTimeChartProps) {
  const line = lines[stopType];
  const measured = trend.points.some((point) => point[line.key] !== null);

  if (!measured) {
    return (
      <p className="text-muted-foreground text-sm">
        No {stopType === "pickup" ? "pickup" : "drop-off"} in this range had an
        appointment and an arrival, so its on-time rate can&apos;t be measured.
      </p>
    );
  }

  const previousPercent = previous ? previous[line.key] : null;

  const previousSeries =
    previous && previousPercent !== null
      ? [
          {
            key: "previous",
            label: `Previous ${rangeDays(previous.from, previous.to)} days: ${previousPercent}%`,
            color: PREVIOUS_COLOR,
          },
        ]
      : [];

  const series = [
    { key: "rate", label: line.label, color: LINE_COLOR },
    ...previousSeries,
  ];

  return (
    <figure
      aria-label={`${line.label} over time`}
      className="flex min-h-0 flex-1 flex-col gap-2"
    >
      <TrendLegend series={series} />
      <TrendChartFrame>
        <LineChart data={trend.points}>
          <CartesianGrid
            stroke="var(--border)"
            strokeDasharray="3 3"
            vertical={false}
          />
          <XAxis
            {...trendAxisProps}
            dataKey="bucketStart"
            minTickGap={24}
            tickFormatter={(value: string) =>
              formatBucketTick(value, trend.granularity)
            }
          />
          <YAxis
            {...trendAxisProps}
            domain={[0, 100]}
            // Room above 100% so a perfect run isn't clipped at the edge.
            padding={{ top: 6 }}
            tickFormatter={(value: number) => `${value}%`}
            ticks={[0, 50, 100]}
            width={TREND_AXIS_WIDTH}
          />
          <Tooltip
            content={<TrendTooltip granularity={trend.granularity} percent />}
            cursor={{ stroke: "var(--input)" }}
          />
          {previousPercent === null ? null : (
            <ReferenceLine
              stroke={PREVIOUS_COLOR}
              strokeDasharray="5 4"
              y={previousPercent}
            />
          )}
          <Line
            activeDot={{ r: 5, stroke: "var(--card)", strokeWidth: 2 }}
            connectNulls
            dataKey={line.key}
            dot={{
              r: 3,
              fill: LINE_COLOR,
              stroke: "var(--card)",
              strokeWidth: 1.5,
            }}
            name={line.label}
            stroke={LINE_COLOR}
            strokeWidth={2}
            type="monotone"
          />
        </LineChart>
      </TrendChartFrame>
    </figure>
  );
}
