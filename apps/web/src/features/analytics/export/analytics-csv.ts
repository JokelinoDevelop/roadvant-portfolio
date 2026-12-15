import type { AnalyticsReport } from "../analytics.types";
import { laneEndLabel } from "../shared/lane-label";

type Cell = string | number | null;

export const ANALYTICS_EXPORTS = [
  { id: "trend", label: "Loads per day or week" },
  { id: "drivers", label: "By driver" },
  { id: "customers", label: "By customer" },
  { id: "carriers", label: "By carrier" },
  { id: "lanes", label: "By lane" },
] as const;

export type AnalyticsExportId = (typeof ANALYTICS_EXPORTS)[number]["id"];

/** One CSV field, quoted when it holds a comma, quote or line break. */
function field(value: Cell) {
  if (value === null) {
    return "";
  }

  const text = String(value);

  return /[",\n\r]/u.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function toCsv(header: string[], rows: Cell[][]) {
  return [header, ...rows].map((row) => row.map(field).join(",")).join("\r\n");
}

/** Cents as dollars with two decimals, so a spreadsheet reads a number. */
function dollars(cents: number | null) {
  return cents === null ? null : (cents / 100).toFixed(2);
}

function rounded(value: number | null) {
  return value === null ? null : Math.round(value);
}

/**
 * One table of the report as CSV. Margin columns appear only when the report
 * carries carrier pay, as on the page.
 */
export function analyticsCsv(report: AnalyticsReport, id: AnalyticsExportId) {
  const withMargin = report.summary.financials !== null;
  const margin = withMargin ? ["Margin (USD)"] : [];

  const marginOf = (cents: number | null) =>
    withMargin ? [dollars(cents)] : [];

  switch (id) {
    case "trend": {
      return toCsv(
        [
          report.trend.granularity === "week" ? "Week of" : "Date",
          "Completed loads",
          "Had a late stop",
          "Pickups on time (%)",
          "Drop-offs on time (%)",
        ],
        report.trend.points.map((point) => [
          point.bucketStart,
          point.completed,
          point.lateLoads,
          point.pickupOnTimePercent,
          point.dropoffOnTimePercent,
        ])
      );
    }

    case "drivers": {
      return toCsv(
        ["Driver", "Loads", "On time (%)", "Avg dwell (min)", "Planned miles"],
        report.drivers.map((row) => [
          row.name,
          row.completed,
          row.onTimePercent,
          rounded(row.averageDwellMinutes),
          rounded(row.plannedMiles),
        ])
      );
    }

    case "customers": {
      return toCsv(
        ["Customer", "Loads", "On time (%)", "Detention", ...margin],
        report.customers.map((row) => [
          row.name,
          row.completed,
          row.onTimePercent,
          row.detentionCandidates,
          ...marginOf(row.marginCents),
        ])
      );
    }

    case "carriers": {
      return toCsv(
        [
          "Carrier",
          "Loads",
          "On time (%)",
          "Avg dwell (min)",
          "Detention",
          ...margin,
        ],
        report.carriers.map((row) => [
          row.name,
          row.completed,
          row.onTimePercent,
          rounded(row.averageDwellMinutes),
          row.detentionCandidates,
          ...marginOf(row.marginCents),
        ])
      );
    }

    case "lanes": {
      return toCsv(
        [
          "From",
          "To",
          "Loads",
          "On time (%)",
          "Avg dwell (min)",
          "Detention",
          ...margin,
        ],
        report.lanes.map((row) => [
          laneEndLabel(row.origin),
          laneEndLabel(row.destination),
          row.completed,
          row.onTimePercent,
          rounded(row.averageDwellMinutes),
          row.detentionCandidates,
          ...marginOf(row.marginCents),
        ])
      );
    }

    default: {
      return id satisfies never;
    }
  }
}

/** "analytics-by-lane-2026-11-11-to-2026-11-24.csv". */
export function analyticsCsvFileName(
  report: AnalyticsReport,
  id: AnalyticsExportId
) {
  const name = id === "trend" ? "loads" : `by-${id.replace(/s$/u, "")}`;

  return `analytics-${name}-${report.range.from}-to-${report.range.to}.csv`;
}
