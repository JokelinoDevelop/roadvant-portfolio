import { Temporal } from "@js-temporal/polyfill";
import { z } from "zod";

import type { AnalyticsDateRange } from "../analytics.types";
import type { AnalyticsRangeSearch } from "./analytics-search";

const isoDate = z.iso.date();

/** Mirrors the API limit; a longer custom range falls back to the default. */
const MAX_RANGE_DAYS = 366;

const PRESET_LENGTH_DAYS = {
  last_7: 7,
  last_30: 30,
  last_90: 90,
} as const;

function rangeEndingToday(today: Temporal.PlainDate, days: number) {
  return { from: today.subtract({ days: days - 1 }), to: today };
}

/** Whether the API will accept these ISO dates as an inclusive range. */
export function isUsableRange(from: string, to: string): boolean {
  // Date inputs can emit 5+ digit years, which neither compare as strings nor
  // parse; Postgres has no year 0, which a half-typed year passes through.
  if (
    !isoDate.safeParse(from).success ||
    !isoDate.safeParse(to).success ||
    from < "0001-01-01" ||
    from > to
  ) {
    return false;
  }

  const days =
    Temporal.PlainDate.from(from).until(Temporal.PlainDate.from(to)).days + 1;

  return days <= MAX_RANGE_DAYS;
}

function isUsableCustomRange({ from, to }: AnalyticsRangeSearch): boolean {
  return from !== undefined && to !== undefined && isUsableRange(from, to);
}

/**
 * Turns the URL's range choice into concrete dates on the organization's
 * clock, so "last 7 days" means the same days the API will bucket. An unusable
 * custom range falls back to the last 30 days rather than failing the page.
 */
export function resolveAnalyticsRange(
  search: AnalyticsRangeSearch,
  timeZone: string,
  now: Date
): AnalyticsDateRange {
  const today = Temporal.Instant.fromEpochMilliseconds(now.getTime())
    .toZonedDateTimeISO(timeZone)
    .toPlainDate();

  const resolved = (() => {
    switch (search.range) {
      case "last_7":
      case "last_30":
      case "last_90": {
        return rangeEndingToday(today, PRESET_LENGTH_DAYS[search.range]);
      }

      case "this_month": {
        return { from: today.with({ day: 1 }), to: today };
      }

      case "last_month": {
        const lastMonth = today.subtract({ months: 1 });

        return {
          from: lastMonth.with({ day: 1 }),
          to: lastMonth.with({ day: lastMonth.daysInMonth }),
        };
      }

      case "custom": {
        return isUsableCustomRange(search) && search.from && search.to
          ? {
              from: Temporal.PlainDate.from(search.from),
              to: Temporal.PlainDate.from(search.to),
            }
          : rangeEndingToday(today, PRESET_LENGTH_DAYS.last_30);
      }

      default: {
        return rangeEndingToday(today, PRESET_LENGTH_DAYS.last_30);
      }
    }
  })();

  return { from: resolved.from.toString(), to: resolved.to.toString() };
}
