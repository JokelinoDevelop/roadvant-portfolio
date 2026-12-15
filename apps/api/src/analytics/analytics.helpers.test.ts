import { expect, describe, it } from "vitest";

import {
  averageDwellMinutes,
  chooseGranularity,
  countInclusiveDays,
  listBucketStarts,
  onTimePercent,
  percentage,
  totalsByStopType,
} from "./analytics.helpers";
import type { StopStatsRow } from "./analytics.types";
import { analyticsQuerySchema } from "./dto/analytics-query.dto";

describe(percentage, () => {
  it("is null rather than NaN when nothing qualifies", () => {
    expect(percentage(0, 0)).toBeNull();
  });

  it("rounds to one decimal", () => {
    expect(percentage(2, 3)).toBe(66.7);
    expect(percentage(3, 3)).toBe(100);
  });
});

describe("on-time and dwell averages", () => {
  it("excludes no-data stops from the on-time denominator", () => {
    expect(onTimePercent({ onTime: 1, late: 1, noData: 8 })).toBe(50);
    expect(onTimePercent({ onTime: 0, late: 0, noData: 3 })).toBeNull();
  });

  it("averages dwell only over stops that have one", () => {
    expect(averageDwellMinutes({ dwellSeconds: 5400, dwellCount: 2 })).toBe(45);
    expect(averageDwellMinutes({ dwellSeconds: 0, dwellCount: 0 })).toBeNull();
  });

  it("reports both stop types even when one has no rows", () => {
    const rows: StopStatsRow[] = [
      {
        group: "a",
        type: "pickup",
        onTime: 2,
        late: 1,
        noData: 0,
        dwellSeconds: 60,
        dwellCount: 1,
        detentionCandidates: 1,
      },
    ];

    expect(totalsByStopType(rows).pickup.onTime).toBe(2);

    expect(totalsByStopType(rows).dropoff).toMatchObject({
      onTime: 0,
      late: 0,
    });
  });
});

describe("range bucketing", () => {
  it("counts both ends of the range", () => {
    expect(countInclusiveDays("2026-03-01", "2026-03-01")).toBe(1);
    expect(countInclusiveDays("2026-03-01", "2026-03-31")).toBe(31);
  });

  it("trends daily up to 31 days and weekly beyond", () => {
    expect(chooseGranularity("2026-03-01", "2026-03-31")).toBe("day");
    expect(chooseGranularity("2026-03-01", "2026-04-01")).toBe("week");
  });

  it("lists every day including quiet ones", () => {
    expect(listBucketStarts("2026-03-30", "2026-04-02", "day")).toStrictEqual([
      "2026-03-30",
      "2026-03-31",
      "2026-04-01",
      "2026-04-02",
    ]);
  });

  it("starts weekly buckets on the Monday on or before `from`", () => {
    // 2026-03-04 is a Wednesday; its week starts Monday 2026-03-02.
    expect(listBucketStarts("2026-03-04", "2026-03-17", "week")).toStrictEqual([
      "2026-03-02",
      "2026-03-09",
      "2026-03-16",
    ]);
  });
});

describe("analytics query validation", () => {
  it("accepts a one-year range and rejects a longer one", () => {
    expect(
      analyticsQuerySchema.safeParse({ from: "2026-01-01", to: "2027-01-01" })
        .success
    ).toBeTruthy();

    expect(
      analyticsQuerySchema.safeParse({ from: "2026-01-01", to: "2027-01-02" })
        .success
    ).toBeFalsy();
  });

  it("rejects reversed and malformed dates", () => {
    expect(
      analyticsQuerySchema.safeParse({ from: "2026-02-02", to: "2026-02-01" })
        .success
    ).toBeFalsy();

    expect(
      analyticsQuerySchema.safeParse({ from: "yesterday", to: "2026-02-01" })
        .success
    ).toBeFalsy();
  });

  it("rejects year 0, which ISO allows but Postgres cannot store", () => {
    expect(
      analyticsQuerySchema.safeParse({ from: "0000-12-31", to: "0001-01-01" })
        .success
    ).toBeFalsy();
  });
});
