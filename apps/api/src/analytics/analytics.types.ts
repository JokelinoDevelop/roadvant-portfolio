export type AnalyticsStopType = "pickup" | "dropoff";

export type TrendGranularity = "day" | "week";

/** Calendar dates (YYYY-MM-DD, inclusive) read in the organization time zone. */
export type AnalyticsRange = {
  from: string;
  to: string;
};

/** Stop outcomes of one group (a bucket, driver, customer or carrier) and stop type. */
export type StopStatsRow = {
  group: string;
  type: AnalyticsStopType;
  onTime: number;
  late: number;
  /** Stops missing an appointment end or an arrival, so on-time is unknown. */
  noData: number;
  dwellSeconds: number;
  /** Stops with both arrival and departure, i.e. the dwell denominator. */
  dwellCount: number;
  detentionCandidates: number;
};

/** Completed loads of one group, the planned distance they cover and their pay. */
export type LoadStatsRow = {
  group: string;
  name: string | null;
  /** The driver's roster entry; only on driver rows, and null off the roster. */
  rosterDriverId: string | null;
  completed: number;
  plannedMeters: number;
  /** The customer rates of the loads that have one, in US cents. */
  revenueCents: number;
  /** The carrier rates of the loads that have one, in US cents. */
  carrierCostCents: number;
  /** Rate minus carrier rate over the loads that have both, in US cents. */
  marginCents: number;
  /** Loads with both rates set, which the margin covers. */
  marginLoads: number;
  /** Loads with at least one stop reached after its window closed. */
  lateLoads: number;
};

export type DeliveryCounts = {
  cancelled: number;
  active: number;
};

export type ReportDimension =
  | "buckets"
  | "drivers"
  | "customers"
  | "carriers"
  | "lanes"
  | "places";

/**
 * Rows of one metric, split into trend buckets and the breakdowns. A lane's
 * and a place's group is a JSON array: `[originCity, originRegion,
 * destinationCity, destinationRegion]` and `[name, city, region]`. Load
 * figures have no places.
 */
export type ReportBreakdown<T> = Record<ReportDimension, T[]>;
