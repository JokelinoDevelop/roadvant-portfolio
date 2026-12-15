import type { CSSProperties } from "react";
import type { TooltipContentProps } from "recharts";

import type { AnalyticsReport } from "../analytics.types";
import { formatBucket } from "./trend-format";

type TrendTooltipProps = Partial<TooltipContentProps<number, string>> & {
  granularity: AnalyticsReport["trend"]["granularity"];
  /** Values are rates: shown as %, a missing one as "No data". */
  percent?: boolean;
};

/** The hovered bucket's date, then each series with its colour key. */
export function TrendTooltip({
  active,
  payload,
  label,
  granularity,
  percent = false,
}: TrendTooltipProps) {
  if (!active || !payload?.length) {
    return null;
  }

  return (
    <div className="bg-popover text-popover-foreground min-w-40 rounded-lg px-3 py-2 text-xs shadow-md">
      <p className="text-muted-foreground mb-1.5 font-medium">
        {formatBucket(String(label), granularity)}
      </p>
      <ul className="grid gap-1">
        {payload.map((entry) => (
          <li className="flex items-center gap-2" key={String(entry.dataKey)}>
            <span
              aria-hidden="true"
              className="size-2 rounded-full bg-(--swatch)"
              // SAFETY: a CSS custom property, which React's CSSProperties type
              // does not list.
              style={{ "--swatch": entry.color } as CSSProperties}
            />
            <span className="text-muted-foreground flex-1">{entry.name}</span>
            <span className="font-medium tabular-nums">
              {formatValue(entry.value, percent)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * A bucket's count or rate. Recharts types the value loosely; a rate with
 * nothing measured arrives as null.
 */
function formatValue(
  value: TooltipContentProps<number, string>["payload"][number]["value"] | null,
  percent: boolean
) {
  if (value === null || value === undefined) {
    return "No data";
  }

  return percent ? `${String(value)}%` : String(value);
}

type TrendLegendProps = {
  series: readonly { key: string; label: string; color: string }[];
};

/** Series keys as text with a colour swatch, so identity never rests on hue. */
export function TrendLegend({ series }: TrendLegendProps) {
  return (
    <ul className="text-muted-foreground flex flex-wrap items-center gap-3 text-xs">
      {series.map((item) => (
        <li className="flex items-center gap-1.5" key={item.key}>
          <span
            aria-hidden="true"
            className="h-0.5 w-3 rounded-full bg-(--swatch)"
            // SAFETY: as above, the series colour as a custom property.
            style={{ "--swatch": item.color } as CSSProperties}
          />
          {item.label}
        </li>
      ))}
    </ul>
  );
}
