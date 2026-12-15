import { Bar, BarChart, CartesianGrid, Tooltip, XAxis, YAxis } from "recharts";

import type { AnalyticsReport } from "../analytics.types";
import { TREND_AXIS_WIDTH, trendAxisProps } from "./trend-axis";
import { TrendChartFrame } from "./trend-chart-frame";
import { formatBucketTick } from "./trend-format";
import { TrendLegend, TrendTooltip } from "./trend-tooltip";

type LoadsChartProps = {
  trend: AnalyticsReport["trend"];
};

const loadSeries = [
  { key: "onTimeLoads", label: "On time", color: "var(--chart-1)" },
  { key: "lateLoads", label: "Had a late stop", color: "var(--chart-4)" },
] as const;

/** Completed loads per bucket as bars, split by whether a stop ran late. */
export function LoadsChart({ trend }: LoadsChartProps) {
  return (
    <figure
      aria-label="Completed loads over time"
      className="flex min-h-0 flex-1 flex-col gap-2"
    >
      <TrendLegend series={loadSeries} />
      <TrendChartFrame>
        <BarChart
          data={trend.points.map((point) => ({
            ...point,
            onTimeLoads: point.completed - point.lateLoads,
          }))}
        >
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
            allowDecimals={false}
            domain={[0, (dataMax: number) => Math.max(dataMax, 4)]}
            width={TREND_AXIS_WIDTH}
          />
          <Tooltip
            content={<TrendTooltip granularity={trend.granularity} />}
            cursor={{ fill: "var(--muted)", radius: 4 }}
          />
          <Bar
            dataKey="onTimeLoads"
            fill="var(--chart-1)"
            maxBarSize={22}
            name="On time"
            stackId="loads"
          />
          <Bar
            dataKey="lateLoads"
            fill="var(--chart-4)"
            maxBarSize={22}
            name="Had a late stop"
            radius={[4, 4, 0, 0]}
            stackId="loads"
          />
        </BarChart>
      </TrendChartFrame>
    </figure>
  );
}
