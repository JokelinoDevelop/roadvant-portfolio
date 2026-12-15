import { z } from "zod";

import { DAILY_TREND_MAX_DAYS, METERS_PER_MILE } from "./analytics.constants";
import type {
  AnalyticsRange,
  AnalyticsStopType,
  StopStatsRow,
  TrendGranularity,
} from "./analytics.types";

const MS_PER_DAY = 86_400_000;
const DAYS_PER_WEEK = 7;
const MONDAY = 1;

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function parseDateUtc(date: string): number {
  return Date.parse(`${date}T00:00:00Z`);
}

function formatDateUtc(epochMs: number): string {
  return new Date(epochMs).toISOString().slice(0, 10);
}

/** Percent (0-100, one decimal) or null when there is nothing to divide by. */
export function percentage(part: number, whole: number): number | null {
  return whole === 0 ? null : round1((part / whole) * 100);
}

export function metersToMiles(meters: number): number {
  return round1(meters / METERS_PER_MILE);
}

/** Number of calendar days from `from` to `to`, both included. */
export function countInclusiveDays(from: string, to: string): number {
  return Math.round((parseDateUtc(to) - parseDateUtc(from)) / MS_PER_DAY) + 1;
}

/**
 * The range of the same length just before this one, or null when it would
 * start before year 1, which Postgres cannot store.
 */
export function previousRange(range: AnalyticsRange): AnalyticsRange | null {
  const days = countInclusiveDays(range.from, range.to);
  const start = parseDateUtc(range.from);
  const from = formatDateUtc(start - days * MS_PER_DAY);

  if (Number.isNaN(Date.parse(from)) || from < "0001-01-01") {
    return null;
  }

  return { from, to: formatDateUtc(start - MS_PER_DAY) };
}

const laneKeySchema = z.tuple([
  z.string(),
  z.string().nullable(),
  z.string(),
  z.string().nullable(),
]);

const placeKeySchema = z.tuple([
  z.string().nullable(),
  z.string().nullable(),
  z.string().nullable(),
]);

/** A lane group key back into its two ends. */
export function parseLaneKey(key: string) {
  const [originCity, originRegion, destinationCity, destinationRegion] =
    laneKeySchema.parse(JSON.parse(key));

  return {
    origin: { city: originCity, region: originRegion },
    destination: { city: destinationCity, region: destinationRegion },
  };
}

/** A place group key back into its name and city. */
export function parsePlaceKey(key: string) {
  const [name, city, region] = placeKeySchema.parse(JSON.parse(key));

  return { name, city, region };
}

export function chooseGranularity(from: string, to: string): TrendGranularity {
  return countInclusiveDays(from, to) <= DAILY_TREND_MAX_DAYS ? "day" : "week";
}

/**
 * Every bucket start (YYYY-MM-DD) covering the range, so quiet days or weeks
 * still appear as zero points. Weeks start on Monday and the first bucket may
 * begin before `from`.
 */
export function listBucketStarts(
  from: string,
  to: string,
  granularity: TrendGranularity
): string[] {
  const end = parseDateUtc(to);
  let cursor = parseDateUtc(from);

  if (granularity === "week") {
    const weekday = new Date(cursor).getUTCDay();
    const daysSinceMonday = (weekday - MONDAY + DAYS_PER_WEEK) % DAYS_PER_WEEK;
    cursor -= daysSinceMonday * MS_PER_DAY;
  }

  const step = granularity === "week" ? DAYS_PER_WEEK * MS_PER_DAY : MS_PER_DAY;
  const starts: string[] = [];

  while (cursor <= end) {
    starts.push(formatDateUtc(cursor));
    cursor += step;
  }

  return starts;
}

export type OnTimeTotals = {
  onTime: number;
  late: number;
  noData: number;
};

export type DwellTotals = {
  dwellSeconds: number;
  dwellCount: number;
};

export type StopTotals = OnTimeTotals &
  DwellTotals & { detentionCandidates: number };

const EMPTY_TOTALS: StopTotals = {
  onTime: 0,
  late: 0,
  noData: 0,
  dwellSeconds: 0,
  dwellCount: 0,
  detentionCandidates: 0,
};

export function sumStopStats(rows: readonly StopStatsRow[]): StopTotals {
  const totals = { ...EMPTY_TOTALS };

  for (const row of rows) {
    totals.onTime += row.onTime;
    totals.late += row.late;
    totals.noData += row.noData;
    totals.dwellSeconds += row.dwellSeconds;
    totals.dwellCount += row.dwellCount;
    totals.detentionCandidates += row.detentionCandidates;
  }

  return totals;
}

/** Totals per stop type, always listing both types. */
export function totalsByStopType(
  rows: readonly StopStatsRow[]
): Record<AnalyticsStopType, StopTotals> {
  return {
    pickup: sumStopStats(rows.filter((row) => row.type === "pickup")),
    dropoff: sumStopStats(rows.filter((row) => row.type === "dropoff")),
  };
}

/** On-time share among stops that have both an arrival and an appointment end. */
export function onTimePercent(totals: OnTimeTotals): number | null {
  return percentage(totals.onTime, totals.onTime + totals.late);
}

export function averageDwellMinutes(totals: DwellTotals): number | null {
  return totals.dwellCount === 0
    ? null
    : round1(totals.dwellSeconds / totals.dwellCount / 60);
}

export function groupBy<T>(
  rows: readonly T[],
  keyOf: (row: T) => string
): Map<string, T[]> {
  const groups = new Map<string, T[]>();

  for (const row of rows) {
    const key = keyOf(row);
    const group = groups.get(key);

    if (group) {
      group.push(row);
    } else {
      groups.set(key, [row]);
    }
  }

  return groups;
}
