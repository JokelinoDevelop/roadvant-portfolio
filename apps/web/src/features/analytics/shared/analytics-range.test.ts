import { describe, expect, it } from "vitest";

import { resolveAnalyticsRange } from "./analytics-range";

// 03:30Z on 1 Mar is still 28 Feb (evening) in Chicago.
const NOW = new Date("2026-03-01T03:30:00Z");

describe(resolveAnalyticsRange, () => {
  it("reads 'today' on the organization's clock, not UTC", () => {
    expect(
      resolveAnalyticsRange({ range: "last_7" }, "America/Chicago", NOW)
    ).toStrictEqual({ from: "2026-02-22", to: "2026-02-28" });

    expect(
      resolveAnalyticsRange({ range: "last_7" }, "UTC", NOW)
    ).toStrictEqual({
      from: "2026-02-23",
      to: "2026-03-01",
    });
  });

  it("covers this month so far and the whole previous month", () => {
    const now = new Date("2026-03-15T12:00:00Z");

    expect(
      resolveAnalyticsRange({ range: "this_month" }, "UTC", now)
    ).toStrictEqual({
      from: "2026-03-01",
      to: "2026-03-15",
    });

    expect(
      resolveAnalyticsRange({ range: "last_month" }, "UTC", now)
    ).toStrictEqual({
      from: "2026-02-01",
      to: "2026-02-28",
    });
  });

  it("rolls last month back across a year boundary", () => {
    expect(
      resolveAnalyticsRange(
        { range: "last_month" },
        "UTC",
        new Date("2026-01-10T12:00:00Z")
      )
    ).toStrictEqual({ from: "2025-12-01", to: "2025-12-31" });
  });

  it("uses a valid custom range and falls back when it is unusable", () => {
    expect(
      resolveAnalyticsRange(
        { range: "custom", from: "2026-01-05", to: "2026-01-09" },
        "UTC",
        NOW
      )
    ).toStrictEqual({ from: "2026-01-05", to: "2026-01-09" });

    const fallback = { from: "2026-01-31", to: "2026-03-01" };

    for (const search of [
      { range: "custom" as const },
      { range: "custom" as const, from: "2026-02-01", to: "2026-01-01" },
      { range: "custom" as const, from: "2024-01-01", to: "2026-01-01" },
      // A half-typed year; Postgres has no year 0.
      { range: "custom" as const, from: "0000-12-31", to: "0001-01-01" },
      // A stray digit in the year; date inputs allow up to six.
      { range: "custom" as const, from: "2026-01-01", to: "20261-01-01" },
    ]) {
      expect(resolveAnalyticsRange(search, "UTC", NOW)).toStrictEqual(fallback);
    }
  });
});
