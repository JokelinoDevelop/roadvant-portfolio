import { useNavigate } from "@tanstack/react-router";

import { RecordHeading } from "@/components/app/record-heading";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatTimeZoneName } from "@/lib/time-zone-name";

import type { AnalyticsDateRange, AnalyticsReport } from "../analytics.types";
import { ExportMenu } from "../export/export-menu";
import { isUsableRange } from "../shared/analytics-range";
import { ANALYTICS_RANGE_PRESETS } from "../shared/analytics-search";
import type {
  AnalyticsRangePreset,
  AnalyticsSearch,
} from "../shared/analytics-search";
import { RangeDateInput } from "./range-date-input";

const presetLabels: Record<AnalyticsRangePreset, string> = {
  last_7: "Last 7 days",
  last_30: "Last 30 days",
  last_90: "Last 90 days",
  this_month: "This month",
  last_month: "Last month",
  custom: "Custom range",
};

const presetItems = ANALYTICS_RANGE_PRESETS.map((preset) => ({
  value: preset,
  label: presetLabels[preset],
}));

/** "Nov 11" for a calendar date, which has no time zone of its own. */
function formatCalendarDay(date: string) {
  return new Intl.DateTimeFormat("en-US", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
}

type AnalyticsHeaderProps = {
  range: AnalyticsDateRange;
  /** The loaded report, which Export saves; undefined while it loads. */
  report: AnalyticsReport | undefined;
  search: AnalyticsSearch;
  timeZone: string;
};

/**
 * The page title under the range it covers, with the range menu and, for a
 * custom range, the two date inputs.
 */
export function AnalyticsHeader({
  range,
  report,
  search,
  timeZone,
}: AnalyticsHeaderProps) {
  const navigate = useNavigate({ from: "/analytics/" });

  const setDate = (key: "from" | "to", value: string) => {
    const next = { ...range, [key]: value };

    // A half-typed or reversed date is not a range yet; keep the last good one.
    if (!isUsableRange(next.from, next.to)) {
      return;
    }

    // Replaced, not pushed: typing a date commits several intermediate days.
    void navigate({
      replace: true,
      search: (previous) => ({ ...previous, range: "custom", ...next }),
    });
  };

  const choosePreset = (preset: AnalyticsRangePreset) => {
    void navigate({
      search: (previous) => ({
        ...previous,
        range: preset,
        from: preset === "custom" ? range.from : undefined,
        to: preset === "custom" ? range.to : undefined,
      }),
    });
  };

  return (
    <RecordHeading
      actions={
        <>
          {search.range === "custom" ? (
            <div className="flex items-center gap-1.5">
              <RangeDateInput
                label="From date"
                max={range.to}
                onEdit={(value) => setDate("from", value)}
                value={range.from}
              />
              <span className="text-muted-foreground">to</span>
              <RangeDateInput
                label="To date"
                min={range.from}
                onEdit={(value) => setDate("to", value)}
                value={range.to}
              />
            </div>
          ) : null}
          <Select
            items={presetItems}
            onValueChange={(next) => {
              if (next !== null) {
                choosePreset(next);
              }
            }}
            value={search.range}
          >
            <SelectTrigger aria-label="Date range">
              <SelectValue>{presetLabels[search.range]}</SelectValue>
            </SelectTrigger>
            <SelectContent align="end">
              {presetItems.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <ExportMenu report={report} />
        </>
      }
      meta={`${formatCalendarDay(range.from)} – ${formatCalendarDay(range.to)} · dates in ${formatTimeZoneName(timeZone)}`}
      title="Analytics"
    />
  );
}
