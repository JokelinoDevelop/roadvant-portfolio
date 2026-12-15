import { describe, expect, it } from "vitest";

import type { AnalyticsReport } from "../analytics.types";
import { buildInsights } from "./analytics-insights";

function stat(onTime: number, late: number) {
  return {
    onTime: {
      onTime,
      late,
      noData: 0,
      percent: (onTime / (onTime + late)) * 100,
    },
    dwell: { averageMinutes: 50 },
  };
}

function report(
  overrides: Partial<AnalyticsReport["summary"]> = {},
  rest: Partial<AnalyticsReport> = {}
): AnalyticsReport {
  return {
    range: {
      from: "2026-11-11",
      to: "2026-11-24",
      timeZone: "America/Chicago",
    },
    summary: {
      deliveries: { completed: 123, cancelled: 2, active: 5 },
      pickup: stat(118, 5),
      dropoff: {
        ...stat(115, 8),
        onTime: { onTime: 115, late: 8, noData: 0, percent: 93 },
      },
      detentionCandidates: 6,
      detentionThresholdMinutes: 120,
      plannedMiles: 1000,
      financials: null,
      previous: {
        from: "2026-10-28",
        to: "2026-11-10",
        completed: 113,
        pickupOnTimePercent: 94,
        dropoffOnTimePercent: 94,
        financials: null,
      },
      ...overrides,
    },
    trend: { granularity: "day", points: [] },
    drivers: [],
    customers: [],
    carriers: [],
    lanes: [],
    hotspots: {
      lateDropoff: {
        name: "Aurora Distribution Center",
        city: "Aurora",
        region: "CO",
        count: 5,
      },
      detention: {
        name: "Sonoran Grocery",
        city: "Phoenix",
        region: "AZ",
        count: 4,
      },
    },
    ...rest,
  };
}

describe(buildInsights, () => {
  it("says where the late drops and the detention happened", () => {
    expect(buildInsights(report())).toStrictEqual([
      {
        id: "dropoff",
        tone: "warning",
        title: "On time slipped at drop-off",
        body: "93%, down 1 point. 5 of the 8 late drops were at Aurora Distribution Center.",
      },
      {
        id: "detention",
        tone: "warning",
        title: "Detention is building up",
        body: "6 stops waited more than 2 hours. 4 of them were at Sonoran Grocery in Phoenix.",
      },
    ]);
  });

  it("compares margin with the previous range for roles that see pay", () => {
    const insights = buildInsights(
      report({
        financials: {
          revenueCents: 107_000,
          carrierCostCents: 75_600,
          marginCents: 31_400,
          marginLoadCount: 10,
        },
        previous: {
          from: "2026-10-28",
          to: "2026-11-10",
          completed: 113,
          pickupOnTimePercent: 94,
          dropoffOnTimePercent: 94,
          financials: {
            revenueCents: 100_000,
            carrierCostCents: 70_000,
            marginCents: 30_000,
            marginLoadCount: 9,
          },
        },
      })
    );

    expect(insights.at(-1)).toStrictEqual({
      id: "margin",
      tone: "good",
      title: "Margin is growing",
      body: "$314, up 5%. Revenue rose 7% while carrier cost rose 8%.",
    });
  });

  it("shows the busiest lane to roles without pay, and nothing with no completed loads", () => {
    const lanes = [
      {
        origin: { city: "Ontario", region: "CA" },
        destination: { city: "Phoenix", region: "AZ" },
        completed: 58,
        onTimePercent: 97,
        averageDwellMinutes: 46,
        detentionCandidates: 4,
        marginCents: null,
      },
    ];

    expect(buildInsights(report({}, { lanes })).at(-1)).toMatchObject({
      title: "Busiest lane",
      body: "Ontario, CA → Phoenix, AZ: 58 loads, 97% on time.",
    });

    expect(
      buildInsights(
        report({ deliveries: { completed: 0, cancelled: 0, active: 0 } })
      )
    ).toStrictEqual([]);
  });

  it("states the rate without a previous range to compare with", () => {
    const [dropoff] = buildInsights(report({ previous: null }));

    expect(dropoff).toMatchObject({
      title: "Drop-offs ran 93% on time",
      body: "8 late drops in this range. 5 of the 8 late drops were at Aurora Distribution Center.",
    });
  });
});
