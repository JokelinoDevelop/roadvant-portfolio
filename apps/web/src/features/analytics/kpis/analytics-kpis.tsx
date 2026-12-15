import { KpiTile, KpiTiles } from "@/components/app/kpi-tile";
import { formatMiles, formatMinutes, formatPercent } from "@/lib/metric-format";
import { formatCompactMoney, formatMoney } from "@/lib/money";

import type { AnalyticsReport } from "../analytics.types";
import type { AnalyticsMetric } from "../shared/analytics-search";
import { MarginAmount } from "../shared/margin-amount";
import { percentChange, pointChange, rangeDays } from "../shared/period-change";
import { ChangeNote } from "./change-note";

type AnalyticsSummary = AnalyticsReport["summary"];

type PreviousSummary = NonNullable<AnalyticsSummary["previous"]>;

type AnalyticsKpisProps = {
  /** Undefined while the first report loads. */
  summary: AnalyticsSummary | undefined;
  /** The figure the trend chart is drawing; null while a table is shown instead. */
  metric: AnalyticsMetric | null;
  onMetricChange: (metric: AnalyticsMetric) => void;
};

/** "vs previous 30 days", or nothing when the report has no previous range. */
function comparedWith(previous: PreviousSummary | null) {
  return previous
    ? `vs previous ${rangeDays(previous.from, previous.to)} days`
    : undefined;
}

/**
 * The headline numbers in one card, each with one line of context. The
 * figures that have a trend are switches that put their chart in the card
 * below; detention and money (or planned miles, for roles that cannot see
 * carrier pay) are not.
 */
export function AnalyticsKpis({
  summary,
  metric,
  onMetricChange,
}: AnalyticsKpisProps) {
  const financials = summary?.financials ?? null;
  const previous = summary?.previous ?? null;

  return (
    <KpiTiles columns={5}>
      <CompletedTile
        onSelect={() => onMetricChange("loads")}
        previous={previous}
        selected={metric === "loads"}
        summary={summary}
      />
      <OnTimeTile
        onSelect={() => onMetricChange("pickup_on_time")}
        previous={previous}
        selected={metric === "pickup_on_time"}
        stopType="pickup"
        summary={summary}
      />
      <OnTimeTile
        onSelect={() => onMetricChange("dropoff_on_time")}
        previous={previous}
        selected={metric === "dropoff_on_time"}
        stopType="dropoff"
        summary={summary}
      />
      <DetentionTile summary={summary} />
      {financials ? (
        <MarginTile
          financials={financials}
          previous={previous?.financials ?? null}
        />
      ) : (
        <KpiTile
          detail="Routed distance of completed loads"
          label="Planned miles"
          loading={summary === undefined}
          value={formatMiles(summary?.plannedMiles ?? 0)}
        />
      )}
    </KpiTiles>
  );
}

type TrendTileProps = {
  summary: AnalyticsSummary | undefined;
  previous: PreviousSummary | null;
  /** Whether the chart is drawing this tile's figure. */
  selected: boolean;
  onSelect: () => void;
};

function CompletedTile({
  summary,
  previous,
  selected,
  onSelect,
}: TrendTileProps) {
  return (
    <KpiTile
      detail={
        summary && (
          <ChangeNote
            change={percentChange(
              summary.deliveries.completed,
              previous?.completed ?? null
            )}
            goodWhen="up"
            unit="percent"
          >
            {comparedWith(previous)}
          </ChangeNote>
        )
      }
      label="Completed loads"
      loading={summary === undefined}
      selection={{ selected, onSelect }}
      value={summary?.deliveries.completed}
    />
  );
}

type OnTimeTileProps = TrendTileProps & {
  stopType: "pickup" | "dropoff";
};

const onTimeLabels = { pickup: "Pickup on time", dropoff: "Drop-off on time" };

function OnTimeTile({
  stopType,
  summary,
  previous,
  selected,
  onSelect,
}: OnTimeTileProps) {
  const percent = summary?.[stopType].onTime.percent ?? null;

  const previousPercent =
    stopType === "pickup"
      ? previous?.pickupOnTimePercent
      : previous?.dropoffOnTimePercent;

  return (
    <KpiTile
      detail={
        summary && (
          <ChangeNote
            change={pointChange(percent, previousPercent ?? null)}
            goodWhen="up"
            unit="points"
          />
        )
      }
      label={onTimeLabels[stopType]}
      loading={summary === undefined}
      selection={{ selected, onSelect }}
      value={formatPercent(percent)}
    />
  );
}

type DetentionTileProps = {
  summary: AnalyticsSummary | undefined;
};

/** Stops that waited past the detention threshold, amber when there are any. */
function DetentionTile({ summary }: DetentionTileProps) {
  return (
    <KpiTile
      detail={
        summary &&
        `Stops over ${formatMinutes(summary.detentionThresholdMinutes)} on site`
      }
      label="Detention candidates"
      loading={summary === undefined}
      tone={summary && summary.detentionCandidates > 0 ? "at-risk" : "neutral"}
      value={summary?.detentionCandidates}
    />
  );
}

type Financials = NonNullable<AnalyticsSummary["financials"]>;

type MarginTileProps = {
  financials: Financials;
  previous: Financials | null;
};

/**
 * Margin for roles that may see carrier pay, with the revenue it came from.
 * The carrier cost and the loads the margin covers are in the number's title.
 */
function MarginTile({ financials, previous }: MarginTileProps) {
  const { marginCents, marginLoadCount } = financials;
  const covered = marginLoadCount === 1 ? "1 load" : `${marginLoadCount} loads`;

  return (
    <KpiTile
      detail={<MarginNote financials={financials} previous={previous} />}
      label="Margin"
      value={
        marginCents === null ? (
          <MarginAmount marginCents={null} />
        ) : (
          <span
            className={marginCents < 0 ? "text-destructive-text" : undefined}
            title={`${formatMoney(marginCents, "USD")} on ${covered} with both rates · ${formatMoney(financials.carrierCostCents, "USD")} carrier cost`}
          >
            {formatCompactMoney(marginCents, "USD")}
          </span>
        )
      }
    />
  );
}

/**
 * A rate nobody entered sums to zero, which reads as "not entered" rather
 * than as nothing earned or owed.
 */
function MarginNote({ financials, previous }: MarginTileProps) {
  if (financials.revenueCents === 0) {
    return "No customer rates entered";
  }

  if (financials.carrierCostCents === 0) {
    return "No carrier rates entered";
  }

  const revenue = `${formatCompactMoney(financials.revenueCents, "USD")} revenue`;

  const change =
    financials.marginCents === null
      ? null
      : percentChange(financials.marginCents, previous?.marginCents ?? null);

  if (change === null) {
    return revenue;
  }

  return (
    <ChangeNote change={change} goodWhen="up" unit="percent">
      {`· ${revenue}`}
    </ChangeNote>
  );
}
