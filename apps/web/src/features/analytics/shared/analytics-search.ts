// oxlint-disable promise/prefer-await-to-then -- These are Zod fallback schemas, not promises.
import { z } from "zod";

export const ANALYTICS_RANGE_PRESETS = [
  "last_7",
  "last_30",
  "last_90",
  "this_month",
  "last_month",
  "custom",
] as const;

/** A malformed date in the URL is dropped rather than failing the route. */
const optionalIsoDate = z
  .union([
    z.iso.date(),
    // The router JSON-parses number-like values, so `?from=2026` arrives as a
    // number; anything that is not an ISO date is dropped.
    z.unknown().transform((): undefined => undefined),
  ])
  .optional();

/** The headline figures the trend chart can draw, one at a time. */
export const ANALYTICS_METRICS = [
  "loads",
  "pickup_on_time",
  "dropoff_on_time",
] as const;

/** What a table groups the range's completed loads by. */
export const ANALYTICS_GROUPINGS = [
  "driver",
  "carrier",
  "customer",
  "lane",
] as const;

/** What the card under the headline figures shows: the chart, or one table. */
export const ANALYTICS_VIEWS = ["overview", ...ANALYTICS_GROUPINGS] as const;

export const analyticsSearchSchema = z.object({
  range: z.enum(ANALYTICS_RANGE_PRESETS).catch("last_30"),
  /** Only meaningful with `range: "custom"`. */
  from: optionalIsoDate,
  to: optionalIsoDate,
  // Defaulted as well as caught, so a link that names only a range is valid.
  metric: z.enum(ANALYTICS_METRICS).default("loads").catch("loads"),
  view: z.enum(ANALYTICS_VIEWS).default("overview").catch("overview"),
});

export type AnalyticsSearch = z.infer<typeof analyticsSearchSchema>;

export type AnalyticsRangePreset = AnalyticsSearch["range"];

export type AnalyticsMetric = AnalyticsSearch["metric"];

export type AnalyticsView = AnalyticsSearch["view"];

export type AnalyticsGrouping = (typeof ANALYTICS_GROUPINGS)[number];

/** The part of the search that picks the report; the rest only changes the view. */
export type AnalyticsRangeSearch = Pick<
  AnalyticsSearch,
  "range" | "from" | "to"
>;
