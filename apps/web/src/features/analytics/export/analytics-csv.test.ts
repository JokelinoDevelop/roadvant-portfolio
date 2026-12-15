import { describe, expect, it } from "vitest";

import type { AnalyticsReport } from "../analytics.types";
import { analyticsCsv, analyticsCsvFileName } from "./analytics-csv";

function report(
  financials: AnalyticsReport["summary"]["financials"]
): AnalyticsReport {
  return {
    range: {
      from: "2026-11-11",
      to: "2026-11-24",
      timeZone: "America/Chicago",
    },
    summary: {
      deliveries: { completed: 2, cancelled: 0, active: 0 },
      pickup: {
        onTime: { onTime: 2, late: 0, noData: 0, percent: 100 },
        dwell: { averageMinutes: null },
      },
      dropoff: {
        onTime: { onTime: 1, late: 1, noData: 0, percent: 50 },
        dwell: { averageMinutes: null },
      },
      detentionCandidates: 0,
      detentionThresholdMinutes: 120,
      plannedMiles: 0,
      financials,
      previous: null,
    },
    trend: { granularity: "day", points: [] },
    drivers: [],
    customers: [
      {
        customerId: "00000000-0000-4000-8000-000000000001",
        name: 'Heartland "Retail", Inc.',
        completed: 2,
        onTimePercent: 75,
        detentionCandidates: 1,
        marginCents: 12_345,
      },
    ],
    carriers: [],
    lanes: [],
    hotspots: { lateDropoff: null, detention: null },
  };
}

describe(analyticsCsv, () => {
  it("quotes names with commas or quotes and writes margin in dollars", () => {
    const csv = analyticsCsv(
      report({
        revenueCents: 1,
        carrierCostCents: 1,
        marginCents: 0,
        marginLoadCount: 1,
      }),
      "customers"
    );

    expect(csv).toBe(
      'Customer,Loads,On time (%),Detention,Margin (USD)\r\n"Heartland ""Retail"", Inc.",2,75,1,123.45'
    );
  });

  it("leaves the margin column out for roles that cannot see pay", () => {
    expect(analyticsCsv(report(null), "customers").split("\r\n")[0]).toBe(
      "Customer,Loads,On time (%),Detention"
    );
  });
});

describe(analyticsCsvFileName, () => {
  it("names the table and the range", () => {
    expect(analyticsCsvFileName(report(null), "lanes")).toBe(
      "analytics-by-lane-2026-11-11-to-2026-11-24.csv"
    );
  });
});
