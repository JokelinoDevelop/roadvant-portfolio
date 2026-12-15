import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import { and, eq, isNull, sql } from "drizzle-orm";
import type { SQL } from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import {
  carriers,
  customers,
  deliveries,
  deliveryStops,
  driverRequests,
  organizations,
  rosterDrivers,
  users,
} from "@/core/database/schemas";
import type { CustomerScope } from "@/teams/customer-scope/customer-scope";
import { customerInScope } from "@/teams/customer-scope/customer-scope.sql";

import {
  completedInRange,
  completionBucket,
  stopAggregates,
} from "./analytics.sql";
import type {
  AnalyticsRange,
  DeliveryCounts,
  LoadStatsRow,
  ReportBreakdown,
  StopStatsRow,
  TrendGranularity,
} from "./analytics.types";

type Scope = {
  organizationId: string;
  /** The viewer's customer scope: every figure counts only their customers' loads. */
  customerScope: CustomerScope;
  range: AnalyticsRange;
  timeZone: string;
};

type Dimension = keyof ReportBreakdown<unknown>;

const acceptedDriverJoin = and(
  eq(driverRequests.deliveryId, deliveries.id),
  eq(driverRequests.state, "accepted")
);

/**
 * The grouped columns of one report query, in grouping-set order. Each set
 * groups by one of them, so that one's `grouping()` is 0 and the rest are 1.
 */
type DimensionKeys = [Dimension, SQL][];

/** Which grouping set a row came from. */
function dimensionOf(keys: DimensionKeys): SQL<Dimension> {
  const cases = keys.map(
    ([dimension, key]) =>
      sql`when grouping(${key}) = 0 then ${sql.raw(`'${dimension}'`)}`
  );

  return sql<Dimension>`case ${sql.join(cases, sql` `)} end`;
}

/** The grouped dimension's key; null for loads without a driver, carrier or lane. */
function groupKey(keys: DimensionKeys) {
  return sql<string | null>`coalesce(${sql.join(
    keys.map(([, key]) => sql`${key}::text`),
    sql`, `
  )})`;
}

/** A current stop of the delivery, first or last by position, of one type. */
function endStop(type: "pickup" | "dropoff", order: "asc" | "desc") {
  return sql`(SELECT es.city, es.region FROM ${deliveryStops} es
    WHERE es.delivery_id = ${deliveries.id} AND es.archived_at IS NULL
      AND es.type = ${sql.raw(`'${type}'`)} AND es.city IS NOT NULL
    ORDER BY es.position ${sql.raw(order)} LIMIT 1)`;
}

/**
 * The delivery's lane as `[originCity, originRegion, destinationCity,
 * destinationRegion]`: its first pickup's city and its last drop-off's. Null
 * when either has no city.
 */
const laneOfDelivery = sql<
  string | null
>`(SELECT json_build_array(o.city, o.region, d.city, d.region)::text
  FROM ${endStop("pickup", "asc")} o, ${endStop("dropoff", "desc")} d)`;

/** Whether any current stop of the delivery was reached after its window closed. */
const deliveryHadLateStop = sql<boolean>`EXISTS (SELECT 1 FROM ${deliveryStops} ls
  WHERE ls.delivery_id = ${deliveries.id} AND ls.archived_at IS NULL
    AND ls.arrived_at > ls.appointment_end)`;

/** A stop's place as `[name, city, region]`; null when it has neither name nor city. */
const placeOfStop = sql<
  string | null
>`case when coalesce(${deliveryStops.locationName}, ${deliveryStops.city}) is not null then json_build_array(${deliveryStops.locationName}, ${deliveryStops.city}, ${deliveryStops.region})::text end`;

/** Grouping sets, one per dimension, each with the extra columns given. */
function groupingSets(
  keys: DimensionKeys,
  extra: (dimension: Dimension) => SQL[]
) {
  const sets = keys.map(([dimension, key]) => {
    const columns = [key, ...extra(dimension)];

    return sql`(${sql.join(columns, sql`, `)})`;
  });

  return sql`grouping sets (${sql.join(sets, sql`, `)})`;
}

/**
 * Splits grouping-set rows by dimension. A null group is the "no accepted
 * driver", "no carrier", "no lane" or "no place" row, which those breakdowns
 * leave out.
 */
function splitByDimension<
  TRow extends { dimension: Dimension; group: string | null },
>(rows: TRow[]) {
  type Grouped = Omit<TRow, "dimension" | "group"> & { group: string };

  const breakdown: ReportBreakdown<Grouped> = {
    buckets: [],
    drivers: [],
    customers: [],
    carriers: [],
    lanes: [],
    places: [],
  };

  for (const { dimension, group, ...row } of rows) {
    if (group !== null) {
      breakdown[dimension].push({ ...row, group });
    }
  }

  return breakdown;
}

/**
 * Live analytics over deliveries completed in a date range. Every metric is
 * aggregated in SQL and scoped to one organization. Stop and load figures each
 * come from one query whose grouping sets produce the trend buckets and the
 * driver, customer and carrier breakdowns together, so a report costs three
 * queries.
 */
@Injectable()
export class AnalyticsRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  async findTimeZone(organizationId: string): Promise<string | null> {
    const [organization] = await this.txHost.tx
      .select({ timeZone: organizations.timeZone })
      .from(organizations)
      .where(eq(organizations.id, organizationId));

    return organization?.timeZone ?? null;
  }

  /** Cancellations in the range, plus loads that are active right now. */
  async countCancelledAndActive(scope: Scope): Promise<DeliveryCounts> {
    const { organizationId, customerScope, range, timeZone } = scope;
    const cancelledDay = sql`(${deliveries.cancelledAt} at time zone ${timeZone}::text)::date`;

    const [counts] = await this.txHost.tx
      .select({
        cancelled: sql<number>`(count(*) filter (where ${deliveries.status} = 'cancelled' and ${cancelledDay} between ${range.from}::date and ${range.to}::date))::int`,
        active: sql<number>`(count(*) filter (where ${deliveries.status} = 'active'))::int`,
      })
      .from(deliveries)
      .where(
        and(
          eq(deliveries.organizationId, organizationId),
          customerInScope(customerScope, deliveries.customerId)
        )
      );

    return counts ?? { cancelled: 0, active: 0 };
  }

  /** Outcomes of the current (non-archived) stops, per stop type and dimension. */
  async stopStats(
    scope: Scope,
    granularity: TrendGranularity
  ): Promise<ReportBreakdown<StopStatsRow>> {
    const { tx } = this.txHost;

    // The CTE evaluates the bucket once, so the outer query groups by its name;
    // repeating the expression would repeat its time-zone parameter, which
    // Postgres does not match against the select list.
    const scopedStops = tx.$with("scoped_stops").as(
      tx
        .select({
          bucket: completionBucket(granularity, scope.timeZone).as("bucket"),
          driverId: sql<string | null>`${driverRequests.matchedUserId}`.as(
            "driver_id"
          ),
          customerId: sql<string>`${deliveries.customerId}`.as("customer_id"),
          carrierId: sql<string | null>`${deliveries.carrierId}`.as(
            "carrier_id"
          ),
          laneKey: laneOfDelivery.as("lane_key"),
          placeKey: placeOfStop.as("place_key"),
          type: deliveryStops.type,
          arrivedAt: deliveryStops.arrivedAt,
          departedAt: deliveryStops.departedAt,
          appointmentEnd: deliveryStops.appointmentEnd,
        })
        .from(deliveryStops)
        .innerJoin(deliveries, eq(deliveries.id, deliveryStops.deliveryId))
        .leftJoin(driverRequests, acceptedDriverJoin)
        .where(and(this.deliveryScope(scope), isNull(deliveryStops.archivedAt)))
    );

    const keys: DimensionKeys = [
      ["buckets", sql`${scopedStops.bucket}`],
      ["drivers", sql`${scopedStops.driverId}`],
      ["customers", sql`${scopedStops.customerId}`],
      ["carriers", sql`${scopedStops.carrierId}`],
      ["lanes", sql`${scopedStops.laneKey}`],
      ["places", sql`${scopedStops.placeKey}`],
    ];

    const type = sql`${scopedStops.type}`;

    const rows = await tx
      .with(scopedStops)
      .select({
        dimension: dimensionOf(keys),
        group: groupKey(keys),
        type: sql<StopStatsRow["type"]>`${type}`,
        ...stopAggregates(scopedStops),
      })
      .from(scopedStops)
      .groupBy(groupingSets(keys, () => [type]));

    return splitByDimension(rows);
  }

  /** Completed loads, their planned distance and their pay, per dimension. */
  async loadStats(
    scope: Scope,
    granularity: TrendGranularity
  ): Promise<ReportBreakdown<LoadStatsRow>> {
    const { tx } = this.txHost;

    const scopedLoads = tx.$with("scoped_loads").as(
      tx
        .select({
          bucket: completionBucket(granularity, scope.timeZone).as("bucket"),
          driverId: sql<string | null>`${driverRequests.matchedUserId}`.as(
            "driver_id"
          ),
          // A driver account on the organization's roster goes by its roster name.
          driverName: sql<
            string | null
          >`coalesce(${rosterDrivers.name}, ${users.name})`.as("driver_name"),
          rosterDriverId: sql<string | null>`${rosterDrivers.id}`.as(
            "roster_driver_id"
          ),
          customerId: sql<string>`${deliveries.customerId}`.as("customer_id"),
          customerName: sql<string>`${customers.name}`.as("customer_name"),
          carrierId: sql<string | null>`${deliveries.carrierId}`.as(
            "carrier_id"
          ),
          carrierName: sql<string | null>`${carriers.name}`.as("carrier_name"),
          laneKey: laneOfDelivery.as("lane_key"),
          hadLateStop: deliveryHadLateStop.as("had_late_stop"),
          drivingDistanceMeters: deliveries.drivingDistanceMeters,
          rateCents: deliveries.rateCents,
          carrierRateCents: deliveries.carrierRateCents,
        })
        .from(deliveries)
        .innerJoin(
          customers,
          and(
            eq(customers.organizationId, deliveries.organizationId),
            eq(customers.id, deliveries.customerId)
          )
        )
        .leftJoin(
          carriers,
          and(
            eq(carriers.organizationId, deliveries.organizationId),
            eq(carriers.id, deliveries.carrierId)
          )
        )
        .leftJoin(driverRequests, acceptedDriverJoin)
        .leftJoin(users, eq(users.id, driverRequests.matchedUserId))
        .leftJoin(
          rosterDrivers,
          and(
            eq(rosterDrivers.organizationId, deliveries.organizationId),
            eq(rosterDrivers.email, sql`lower(${users.email})`)
          )
        )
        .where(this.deliveryScope(scope))
    );

    const driverId = sql`${scopedLoads.driverId}`;

    const keys: DimensionKeys = [
      ["buckets", sql`${scopedLoads.bucket}`],
      ["drivers", driverId],
      ["customers", sql`${scopedLoads.customerId}`],
      ["carriers", sql`${scopedLoads.carrierId}`],
      ["lanes", sql`${scopedLoads.laneKey}`],
    ];

    const driverName = sql`${scopedLoads.driverName}`;
    const customerName = sql`${scopedLoads.customerName}`;
    const carrierName = sql`${scopedLoads.carrierName}`;

    const rows = await tx
      .with(scopedLoads)
      .select({
        dimension: dimensionOf(keys),
        group: groupKey(keys),
        name: sql<
          string | null
        >`coalesce(${driverName}, ${customerName}, ${carrierName})`,
        // Only driver rows carry it; one account matches at most one roster entry.
        rosterDriverId: sql<
          string | null
        >`case when grouping(${driverId}) = 0 then max(${scopedLoads.rosterDriverId}::text) end`,
        completed: sql<number>`count(*)::int`,
        plannedMeters: sql<number>`coalesce(sum(${scopedLoads.drivingDistanceMeters}), 0)::float8`,
        // bigint: a quarter of loads can exceed what a 32-bit cents sum holds.
        revenueCents:
          sql<number>`coalesce(sum(${scopedLoads.rateCents}), 0)::bigint`.mapWith(
            Number
          ),
        carrierCostCents:
          sql<number>`coalesce(sum(${scopedLoads.carrierRateCents}), 0)::bigint`.mapWith(
            Number
          ),
        marginCents:
          sql<number>`coalesce(sum(${scopedLoads.rateCents} - ${scopedLoads.carrierRateCents}), 0)::bigint`.mapWith(
            Number
          ),
        marginLoads: sql<number>`(count(*) filter (where ${scopedLoads.rateCents} is not null and ${scopedLoads.carrierRateCents} is not null))::int`,
        lateLoads: sql<number>`(count(*) filter (where ${scopedLoads.hadLateStop}))::int`,
      })
      .from(scopedLoads)
      .groupBy(
        groupingSets(keys, (dimension) => {
          const names: Partial<Record<Dimension, SQL>> = {
            drivers: driverName,
            customers: customerName,
            carriers: carrierName,
          };

          const name = names[dimension];

          return name ? [name] : [];
        })
      );

    return splitByDimension(rows);
  }

  private deliveryScope({
    organizationId,
    customerScope,
    range,
    timeZone,
  }: Scope) {
    return and(
      eq(deliveries.organizationId, organizationId),
      customerInScope(customerScope, deliveries.customerId),
      completedInRange(range, timeZone)
    );
  }
}
