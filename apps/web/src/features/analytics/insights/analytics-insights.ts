import { formatCompactMoney } from "@/lib/money";

import type { AnalyticsReport } from "../analytics.types";
import { laneLabel } from "../shared/lane-label";
import { percentChange, pointChange } from "../shared/period-change";

export type InsightTone = "good" | "warning" | "neutral";

export type Insight = {
  id: string;
  tone: InsightTone;
  title: string;
  body: string;
};

type Hotspot = NonNullable<AnalyticsReport["hotspots"]["lateDropoff"]>;

/** "Aurora DC", "Aurora DC in Aurora", or the city alone. */
function placeName({ name, city }: Hotspot) {
  if (name && city && !name.includes(city)) {
    return `${name} in ${city}`;
  }

  return name ?? city ?? "one place";
}

function plural(count: number, noun: string) {
  return `${count} ${count === 1 ? noun : `${noun}s`}`;
}

/** "down 1 point", "up 3 points", "unchanged". */
function pointWords(change: number) {
  if (change === 0) {
    return "unchanged";
  }

  const size = Math.abs(change);

  return `${change > 0 ? "up" : "down"} ${size} ${size === 1 ? "point" : "points"}`;
}

function dropoffInsight(report: AnalyticsReport): Insight | null {
  const { onTime } = report.summary.dropoff;

  if (onTime.percent === null) {
    return null;
  }

  const change = pointChange(
    onTime.percent,
    report.summary.previous?.dropoffOnTimePercent ?? null
  );

  const late = report.hotspots.lateDropoff;

  const where =
    late && late.count > 1
      ? ` ${late.count} of the ${onTime.late} late drops were at ${placeName(late)}.`
      : "";

  if (change === null) {
    return {
      id: "dropoff",
      tone: onTime.late === 0 ? "good" : "neutral",
      title: `Drop-offs ran ${onTime.percent}% on time`,
      body: `${plural(onTime.late, "late drop")} in this range.${where}`,
    };
  }

  let title = "On time held at drop-off";
  let tone: InsightTone = "neutral";

  if (change < 0) {
    title = "On time slipped at drop-off";
    tone = "warning";
  } else if (change > 0) {
    title = "On time improved at drop-off";
    tone = "good";
  }

  return {
    id: "dropoff",
    tone,
    title,
    body: `${onTime.percent}%, ${pointWords(change)}.${where}`,
  };
}

function detentionInsight(report: AnalyticsReport): Insight | null {
  const { detentionCandidates: count, detentionThresholdMinutes } =
    report.summary;

  const hours = detentionThresholdMinutes / 60;

  const threshold = Number.isInteger(hours)
    ? `${hours} ${hours === 1 ? "hour" : "hours"}`
    : `${detentionThresholdMinutes} minutes`;

  if (count === 0) {
    return {
      id: "detention",
      tone: "good",
      title: "No detention to chase",
      body: `No stop waited more than ${threshold} in this range.`,
    };
  }

  const place = report.hotspots.detention;

  const where =
    place && place.count > 1
      ? ` ${place.count} of them were at ${placeName(place)}.`
      : "";

  return {
    id: "detention",
    tone: "warning",
    title:
      count > 1 ? "Detention is building up" : "One stop ran into detention",
    body: `${plural(count, "stop")} waited more than ${threshold}.${where}`,
  };
}

/** "rose 7%", "fell 3%", "held"; "is new" with nothing before. */
function moveWords(change: number | null) {
  if (change === null) {
    return "has nothing to compare with";
  }

  if (change === 0) {
    return "held";
  }

  return `${change > 0 ? "rose" : "fell"} ${Math.abs(change)}%`;
}

function marginInsight(report: AnalyticsReport): Insight | null {
  const { financials, previous } = report.summary;

  if (!financials || financials.marginCents === null) {
    return null;
  }

  const before = previous?.financials ?? null;

  const change = percentChange(
    financials.marginCents,
    before?.marginCents ?? null
  );

  const margin = formatCompactMoney(financials.marginCents, "USD");

  const revenue = moveWords(
    percentChange(financials.revenueCents, before?.revenueCents ?? null)
  );

  const cost = moveWords(
    percentChange(financials.carrierCostCents, before?.carrierCostCents ?? null)
  );

  let title = "Margin is holding";
  let tone: InsightTone = "neutral";

  if (change !== null && change <= -3) {
    title = "Margin is slipping";
    tone = "warning";
  } else if (change !== null && change >= 3) {
    title = "Margin is growing";
    tone = "good";
  }

  return {
    id: "margin",
    tone,
    title,
    body:
      change === null
        ? `${margin} on ${plural(financials.marginLoadCount, "load")} with both rates.`
        : `${margin}, ${change >= 0 ? "up" : "down"} ${Math.abs(change)}%. Revenue ${revenue} while carrier cost ${cost}.`,
  };
}

function laneInsight(report: AnalyticsReport): Insight | null {
  const [busiest] = report.lanes;

  if (!busiest) {
    return null;
  }

  const onTime =
    busiest.onTimePercent === null ? "" : `, ${busiest.onTimePercent}% on time`;

  return {
    id: "lane",
    tone: "neutral",
    title: "Busiest lane",
    body: `${laneLabel(busiest)}: ${plural(busiest.completed, "load")}${onTime}.`,
  };
}

/**
 * Up to three plain-language findings from the report: drop-off timeliness,
 * detention, and margin (or the busiest lane for roles that cannot see pay).
 * Nothing when no load was completed.
 */
export function buildInsights(report: AnalyticsReport): Insight[] {
  if (report.summary.deliveries.completed === 0) {
    return [];
  }

  return [
    dropoffInsight(report),
    detentionInsight(report),
    marginInsight(report) ?? laneInsight(report),
  ].filter((insight) => insight !== null);
}
