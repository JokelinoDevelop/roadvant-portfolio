import type { AnalyticsDateRange } from "@/features/analytics/analytics.types";
import { resolveAnalyticsRange } from "@/features/analytics/shared/analytics-range";

/** The periods the Performance tab offers; "all" is the customer's whole record. */
export const customerPerformancePeriods = [
  "all",
  "last_30",
  "last_90",
  "this_month",
  "last_month",
] as const;

export type CustomerPerformancePeriod =
  (typeof customerPerformancePeriods)[number];

export const customerPerformancePeriodLabels: Record<
  CustomerPerformancePeriod,
  string
> = {
  all: "All time",
  last_30: "Last 30 days",
  last_90: "Last 90 days",
  this_month: "This month",
  last_month: "Last month",
};

/**
 * The period as dates on the organization's clock, using the analytics
 * page's presets so "last month" means the same days everywhere; null is
 * all-time.
 */
export function resolveCustomerPerformanceRange(
  period: CustomerPerformancePeriod,
  timeZone: string,
  now: Date
): AnalyticsDateRange | null {
  return period === "all"
    ? null
    : resolveAnalyticsRange({ range: period }, timeZone, now);
}
