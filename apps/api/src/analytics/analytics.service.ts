import { Injectable } from "@nestjs/common";

import type { CustomerScope } from "@/teams/customer-scope/customer-scope";

import { DETENTION_THRESHOLD_MINUTES, MAX_LANES } from "./analytics.constants";
import {
  averageDwellMinutes,
  chooseGranularity,
  groupBy,
  listBucketStarts,
  metersToMiles,
  onTimePercent,
  parseLaneKey,
  parsePlaceKey,
  previousRange,
  sumStopStats,
  totalsByStopType,
} from "./analytics.helpers";
import type { StopTotals } from "./analytics.helpers";
import { AnalyticsRepository } from "./analytics.repository";
import type {
  AnalyticsRange,
  LoadStatsRow,
  StopStatsRow,
} from "./analytics.types";
import type { AnalyticsResponseInput } from "./dto/analytics-response.dto";

function stopTypeStat(totals: StopTotals) {
  return {
    onTime: {
      onTime: totals.onTime,
      late: totals.late,
      noData: totals.noData,
      percent: onTimePercent(totals),
    },
    dwell: { averageMinutes: averageDwellMinutes(totals) },
  };
}

type ReportScope = {
  organizationId: string;
  customerScope: CustomerScope;
  range: AnalyticsRange;
  timeZone: string;
};

function financialsOf(
  totals: ReturnType<typeof sumLoads>,
  canViewCarrierPay: boolean
) {
  return canViewCarrierPay
    ? {
        revenueCents: totals.revenueCents,
        carrierCostCents: totals.carrierCostCents,
        marginCents: totals.marginLoads === 0 ? null : totals.marginCents,
        marginLoadCount: totals.marginLoads,
      }
    : null;
}

/** The place with the highest count, or null when every count is 0. */
function topPlace(
  places: readonly StopStatsRow[],
  count: (row: StopStatsRow) => number
) {
  const totals = new Map<string, number>();

  for (const row of places) {
    totals.set(row.group, (totals.get(row.group) ?? 0) + count(row));
  }

  let top: { group: string; count: number } | null = null;

  for (const [group, value] of totals) {
    if (value > 0 && (!top || value > top.count)) {
      top = { group, count: value };
    }
  }

  return top ? { ...parsePlaceKey(top.group), count: top.count } : null;
}

function sumLoads(rows: readonly LoadStatsRow[]) {
  const totals = {
    completed: 0,
    plannedMeters: 0,
    revenueCents: 0,
    carrierCostCents: 0,
    marginCents: 0,
    marginLoads: 0,
    lateLoads: 0,
  };

  for (const row of rows) {
    totals.lateLoads += row.lateLoads;
    totals.completed += row.completed;
    totals.plannedMeters += row.plannedMeters;
    totals.revenueCents += row.revenueCents;
    totals.carrierCostCents += row.carrierCostCents;
    totals.marginCents += row.marginCents;
    totals.marginLoads += row.marginLoads;
  }

  return totals;
}

/**
 * A group's margin, or null when the actor cannot see carrier pay or no load
 * has both rates to measure it from.
 */
function visibleMargin(load: LoadStatsRow, canViewCarrierPay: boolean) {
  if (!canViewCarrierPay || load.marginLoads === 0) {
    return null;
  }

  return load.marginCents;
}

@Injectable()
export class AnalyticsService {
  constructor(private readonly repository: AnalyticsRepository) {}

  /**
   * Builds the analytics report for deliveries completed in the range, read on
   * the organization's calendar. Stop-level metrics cover the current stops of
   * those deliveries; summary figures are sums of the trend buckets so the two
   * always agree. Revenue, carrier cost and margin are included only when
   * `canViewCarrierPay` (the caller's `rate:read`).
   */
  async getReport(
    organizationId: string,
    customerScope: CustomerScope,
    range: AnalyticsRange,
    canViewCarrierPay: boolean
  ): Promise<AnalyticsResponseInput> {
    // The organization exists: the session's active organization was resolved
    // by the auth layer, so a missing row is an invariant violation.
    const timeZone = await this.repository.findTimeZone(organizationId);

    if (!timeZone) {
      throw new Error(`Organization ${organizationId} has no time zone`);
    }

    const scope: ReportScope = {
      organizationId,
      customerScope,
      range,
      timeZone,
    };

    const granularity = chooseGranularity(range.from, range.to);

    // Stop and load figures each cover every dimension in one query; the
    // previous range adds the same two.
    const [counts, stops, loads, previous] = await Promise.all([
      this.repository.countCancelledAndActive(scope),
      this.repository.stopStats(scope, granularity),
      this.repository.loadStats(scope, granularity),
      this.previousSummary(scope, canViewCarrierPay),
    ]);

    const loadTotals = sumLoads(loads.buckets);
    const stopTotals = totalsByStopType(stops.buckets);

    return {
      range: { ...range, timeZone },
      summary: {
        deliveries: { completed: loadTotals.completed, ...counts },
        pickup: stopTypeStat(stopTotals.pickup),
        dropoff: stopTypeStat(stopTotals.dropoff),
        detentionCandidates:
          stopTotals.pickup.detentionCandidates +
          stopTotals.dropoff.detentionCandidates,
        detentionThresholdMinutes: DETENTION_THRESHOLD_MINUTES,
        plannedMiles: metersToMiles(loadTotals.plannedMeters),
        financials: financialsOf(loadTotals, canViewCarrierPay),
        previous,
      },
      trend: {
        granularity,
        points: this.buildTrend(
          range,
          granularity,
          stops.buckets,
          loads.buckets
        ),
      },
      drivers: this.buildDrivers(stops.drivers, loads.drivers),
      customers: this.buildCustomers(
        stops.customers,
        loads.customers,
        canViewCarrierPay
      ),
      carriers: this.buildCarriers(
        stops.carriers,
        loads.carriers,
        canViewCarrierPay
      ),
      lanes: this.buildLanes(stops.lanes, loads.lanes, canViewCarrierPay),
      hotspots: {
        lateDropoff: topPlace(stops.places, (row) =>
          row.type === "dropoff" ? row.late : 0
        ),
        detention: topPlace(stops.places, (row) => row.detentionCandidates),
      },
    };
  }

  /** Completed loads, on time and pay over the range just before. */
  private async previousSummary(
    scope: ReportScope,
    canViewCarrierPay: boolean
  ) {
    const range = previousRange(scope.range);

    if (!range) {
      return null;
    }

    const previousScope = { ...scope, range };

    // Weekly buckets: only the totals are read, so fewer rows will do.
    const [stops, loads] = await Promise.all([
      this.repository.stopStats(previousScope, "week"),
      this.repository.loadStats(previousScope, "week"),
    ]);

    const loadTotals = sumLoads(loads.buckets);
    const stopTotals = totalsByStopType(stops.buckets);

    return {
      ...range,
      completed: loadTotals.completed,
      pickupOnTimePercent: onTimePercent(stopTotals.pickup),
      dropoffOnTimePercent: onTimePercent(stopTotals.dropoff),
      financials: financialsOf(loadTotals, canViewCarrierPay),
    };
  }

  private buildLanes(
    stops: StopStatsRow[],
    loads: LoadStatsRow[],
    canViewCarrierPay: boolean
  ) {
    const stopsByLane = groupBy(stops, (row) => row.group);

    return loads
      .toSorted(
        (a, b) => b.completed - a.completed || a.group.localeCompare(b.group)
      )
      .slice(0, MAX_LANES)
      .map((load) => {
        const totals = sumStopStats(stopsByLane.get(load.group) ?? []);

        return {
          ...parseLaneKey(load.group),
          completed: load.completed,
          onTimePercent: onTimePercent(totals),
          averageDwellMinutes: averageDwellMinutes(totals),
          detentionCandidates: totals.detentionCandidates,
          marginCents: visibleMargin(load, canViewCarrierPay),
        };
      });
  }

  private buildTrend(
    range: AnalyticsRange,
    granularity: "day" | "week",
    stops: StopStatsRow[],
    loads: LoadStatsRow[]
  ) {
    const stopsByBucket = groupBy(stops, (row) => row.group);
    const loadsByBucket = new Map(loads.map((row) => [row.group, row]));

    return listBucketStarts(range.from, range.to, granularity).map(
      (bucketStart) => {
        const totals = totalsByStopType(stopsByBucket.get(bucketStart) ?? []);
        const load = loadsByBucket.get(bucketStart);

        return {
          bucketStart,
          completed: load?.completed ?? 0,
          lateLoads: load?.lateLoads ?? 0,
          pickupOnTimePercent: onTimePercent(totals.pickup),
          dropoffOnTimePercent: onTimePercent(totals.dropoff),
        };
      }
    );
  }

  private buildDrivers(stops: StopStatsRow[], loads: LoadStatsRow[]) {
    const stopsByDriver = groupBy(stops, (row) => row.group);

    return loads.map((load) => {
      const totals = sumStopStats(stopsByDriver.get(load.group) ?? []);

      return {
        driverId: load.group,
        name: load.name ?? "",
        rosterDriverId: load.rosterDriverId,
        completed: load.completed,
        onTimePercent: onTimePercent(totals),
        averageDwellMinutes: averageDwellMinutes(totals),
        plannedMiles: metersToMiles(load.plannedMeters),
      };
    });
  }

  private buildCarriers(
    stops: StopStatsRow[],
    loads: LoadStatsRow[],
    canViewCarrierPay: boolean
  ) {
    const stopsByCarrier = groupBy(stops, (row) => row.group);

    return loads.map((load) => {
      const totals = sumStopStats(stopsByCarrier.get(load.group) ?? []);

      return {
        carrierId: load.group,
        name: load.name ?? "",
        completed: load.completed,
        onTimePercent: onTimePercent(totals),
        averageDwellMinutes: averageDwellMinutes(totals),
        detentionCandidates: totals.detentionCandidates,
        marginCents: visibleMargin(load, canViewCarrierPay),
      };
    });
  }

  private buildCustomers(
    stops: StopStatsRow[],
    loads: LoadStatsRow[],
    canViewCarrierPay: boolean
  ) {
    const stopsByCustomer = groupBy(stops, (row) => row.group);

    return loads.map((load) => {
      const totals = sumStopStats(stopsByCustomer.get(load.group) ?? []);

      return {
        customerId: load.group,
        name: load.name ?? "",
        completed: load.completed,
        onTimePercent: onTimePercent(totals),
        detentionCandidates: totals.detentionCandidates,
        marginCents: visibleMargin(load, canViewCarrierPay),
      };
    });
  }
}
