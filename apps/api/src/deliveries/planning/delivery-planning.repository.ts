import { TransactionHost } from "@nestjs-cls/transactional";
import { Inject, Injectable } from "@nestjs/common";
import {
  and,
  asc,
  desc,
  eq,
  gte,
  isNull,
  notInArray,
  or,
  sql,
} from "drizzle-orm";
import type { SQL } from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import { distanceMeters, geographyPoint } from "@/core/database/geography";
import {
  customers,
  deliveries,
  deliveryStops,
  rosterDrivers,
} from "@/core/database/schemas";
import type { CustomerScope } from "@/teams/customer-scope/customer-scope";
import { customerInScope } from "@/teams/customer-scope/customer-scope.sql";

/** How far back the lane history looks. */
const LANE_HISTORY_DAYS = 365;

/** Enough booked loads for the rate hint and the drivers' run counts. */
const LANE_HISTORY_LIMIT = 200;

/** One end of a lane: a saved location and/or a city and region. */
export type LaneEnd = {
  customerLocationId?: string;
  city?: string;
  region?: string;
};

type Point = { latitude: number; longitude: number };

type Tx = TransactionHost<DrizzleTransactionAdapter>["tx"];

/** Enough booked loads to find a customer's most used lanes. */
const RECENT_LANE_LOAD_LIMIT = 500;

/** How many customers the builder offers as recent. */
const RECENT_CUSTOMER_LIMIT = 5;

/** The first (`asc`) or last (`desc`) current stop of each delivery, as a LATERAL subquery. */
function endStopLateral(tx: Tx, direction: "asc" | "desc", alias: string) {
  return tx
    .select({
      customerLocationId: deliveryStops.customerLocationId,
      locationName: deliveryStops.locationName,
      city: deliveryStops.city,
      region: deliveryStops.region,
    })
    .from(deliveryStops)
    .where(
      and(
        eq(deliveryStops.deliveryId, deliveries.id),
        isNull(deliveryStops.archivedAt)
      )
    )
    .orderBy(
      direction === "asc"
        ? asc(deliveryStops.position)
        : desc(deliveryStops.position)
    )
    .limit(1)
    .as(alias);
}

type EndStop = ReturnType<typeof endStopLateral>;

/**
 * A past stop at this end: picked from the same saved location, or in the
 * same city and region (case-insensitive; no region matches no region).
 */
function matchesEnd(stop: EndStop, end: LaneEnd) {
  const conditions: SQL[] = [];

  if (end.customerLocationId) {
    conditions.push(eq(stop.customerLocationId, end.customerLocationId));
  }

  if (end.city) {
    conditions.push(
      sql`(lower(${stop.city}) = lower(${end.city}) AND coalesce(lower(${stop.region}), '') = lower(${end.region ?? ""}))`
    );
  }

  return or(...conditions);
}

@Injectable()
export class DeliveryPlanningRepository {
  constructor(
    @Inject(TransactionHost)
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  /** The load number of the organization's most recently created delivery. */
  async findLatestLoadNumber(organizationId: string) {
    const [latest] = await this.txHost.tx
      .select({ loadNumber: deliveries.loadNumber })
      .from(deliveries)
      .where(eq(deliveries.organizationId, organizationId))
      .orderBy(desc(deliveries.createdAt), desc(deliveries.id))
      .limit(1);

    return latest?.loadNumber;
  }

  /**
   * The highest number among the organization's load numbers that are
   * `prefix` followed only by digits; undefined when none is.
   */
  async findHighestInSequence(organizationId: string, prefix: string) {
    const suffix = sql`substr(${deliveries.loadNumber}, ${prefix.length + 1})`;

    const [row] = await this.txHost.tx
      .select({ highest: sql<string | null>`max(${suffix}::numeric)::text` })
      .from(deliveries)
      .where(
        and(
          eq(deliveries.organizationId, organizationId),
          sql`starts_with(${deliveries.loadNumber}, ${prefix})`,
          sql`${suffix} ~ '^[0-9]{1,18}$'`
        )
      );

    return row?.highest ?? undefined;
  }

  /**
   * The customer's booked loads, when the viewer's scope covers the customer, (not drafts, not cancelled) from the last
   * year whose first stop is at `pickup` and last stop at `dropoff`, newest
   * first, with their customer rate and roster driver.
   */
  findLaneLoads(
    organizationId: string,
    scope: CustomerScope,
    customerId: string,
    pickup: LaneEnd,
    dropoff: LaneEnd
  ) {
    const since = new Date(Date.now() - LANE_HISTORY_DAYS * 86_400_000);

    const { tx } = this.txHost;
    const firstStop = endStopLateral(tx, "asc", "first_stop");
    const lastStop = endStopLateral(tx, "desc", "last_stop");

    return tx
      .select({
        deliveryId: deliveries.id,
        loadNumber: deliveries.loadNumber,
        rateCents: deliveries.rateCents,
        rosterDriverId: deliveries.rosterDriverId,
        createdAt: deliveries.createdAt,
      })
      .from(deliveries)
      .innerJoinLateral(firstStop, sql`true`)
      .innerJoinLateral(lastStop, sql`true`)
      .where(
        and(
          eq(deliveries.organizationId, organizationId),
          eq(deliveries.customerId, customerId),
          customerInScope(scope, deliveries.customerId),
          notInArray(deliveries.status, ["draft", "cancelled"]),
          gte(deliveries.createdAt, since),
          matchesEnd(firstStop, pickup),
          matchesEnd(lastStop, dropoff)
        )
      )
      .orderBy(desc(deliveries.createdAt), desc(deliveries.id))
      .limit(LANE_HISTORY_LIMIT);
  }

  /**
   * The customer's booked loads from the last year with their first and
   * last stop, rates and roster driver, newest first, when the viewer's
   * scope covers the customer.
   */
  async findRecentLaneLoads(
    organizationId: string,
    scope: CustomerScope,
    customerId: string
  ) {
    const since = new Date(Date.now() - LANE_HISTORY_DAYS * 86_400_000);

    const { tx } = this.txHost;
    const firstStop = endStopLateral(tx, "asc", "first_stop");
    const lastStop = endStopLateral(tx, "desc", "last_stop");

    const rows = await tx
      .select({
        deliveryId: deliveries.id,
        createdAt: deliveries.createdAt,
        rateCents: deliveries.rateCents,
        driverPayCents: deliveries.driverPayCents,
        rosterDriverId: deliveries.rosterDriverId,
        rosterDriverName: rosterDrivers.name,
        pickup: {
          customerLocationId: firstStop.customerLocationId,
          locationName: firstStop.locationName,
          city: firstStop.city,
          region: firstStop.region,
        },
        dropoff: {
          customerLocationId: lastStop.customerLocationId,
          locationName: lastStop.locationName,
          city: lastStop.city,
          region: lastStop.region,
        },
      })
      .from(deliveries)
      .innerJoinLateral(firstStop, sql`true`)
      .innerJoinLateral(lastStop, sql`true`)
      .leftJoin(rosterDrivers, eq(rosterDrivers.id, deliveries.rosterDriverId))
      .where(
        and(
          eq(deliveries.organizationId, organizationId),
          eq(deliveries.customerId, customerId),
          customerInScope(scope, deliveries.customerId),
          notInArray(deliveries.status, ["draft", "cancelled"]),
          gte(deliveries.createdAt, since)
        )
      )
      .orderBy(desc(deliveries.createdAt), desc(deliveries.id))
      .limit(RECENT_LANE_LOAD_LIMIT);

    // A delivery with one stop has the same first and last stop: not a lane.
    return rows.filter(
      (row) =>
        row.pickup.customerLocationId !== row.dropoff.customerLocationId ||
        row.pickup.city !== row.dropoff.city ||
        row.pickup.customerLocationId === null
    );
  }

  /** Current customers in scope by their newest load (any but cancelled), newest first. */
  findRecentCustomers(organizationId: string, scope: CustomerScope) {
    const lastLoadAt = sql<Date>`max(${deliveries.createdAt})`.mapWith(
      deliveries.createdAt
    );

    return this.txHost.tx
      .select({ id: customers.id, name: customers.name, lastLoadAt })
      .from(deliveries)
      .innerJoin(customers, eq(customers.id, deliveries.customerId))
      .where(
        and(
          eq(deliveries.organizationId, organizationId),
          customerInScope(scope, deliveries.customerId),
          notInArray(deliveries.status, ["cancelled"]),
          isNull(customers.archivedAt)
        )
      )
      .groupBy(customers.id, customers.name)
      .orderBy(desc(lastLoadAt))
      .limit(RECENT_CUSTOMER_LIMIT);
  }

  /** Straight-line distance in metres between each consecutive pair of points, from PostGIS. */
  async findStraightLineLegs(points: readonly Point[]): Promise<number[]> {
    const legs = points.slice(1).map((point, index) => {
      const previous = points[index] ?? point;

      return distanceMeters(
        geographyPoint(previous.latitude, previous.longitude),
        geographyPoint(point.latitude, point.longitude)
      );
    });

    const rows = await this.txHost.tx.execute<{ legs: number[] }>(
      sql`SELECT ARRAY[${sql.join(legs, sql`, `)}]::float8[] AS legs`
    );

    return (rows.rows[0]?.legs ?? []).map(Number);
  }
}
