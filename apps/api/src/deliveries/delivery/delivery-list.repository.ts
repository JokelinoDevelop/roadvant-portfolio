import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import type { SQL } from "drizzle-orm";
import {
  and,
  eq,
  inArray,
  isNotNull,
  isNull,
  gte,
  lt,
  or,
  sql,
} from "drizzle-orm";

import { containsText } from "@/common/database/query-filters";
import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import type { Delivery } from "@/core/database/schemas";
import {
  carriers,
  rosterDrivers,
  customers,
  deliveries,
  deliveryStops,
  driverRequests,
  organizations,
} from "@/core/database/schemas";
import type { CustomerScope } from "@/teams/customer-scope/customer-scope";
import { customerInScope } from "@/teams/customer-scope/customer-scope.sql";

import {
  attentionConditions,
  attentionFlags,
  needsAttention,
  needsCloseOut,
  snoozedAttention,
} from "./delivery-attention.rules";
import {
  currentRouteOffSince,
  etaBasedOnAt,
  progressMayBeStale,
  projectedEtaAt,
  routedDistanceMeters,
} from "./delivery-eta.sql";
import { toDeliveryListItem } from "./delivery-list-item";
import { DeliveryListRowsRepository } from "./delivery-list-rows.repository";
import {
  attentionFilter,
  countWhere,
  listOrder,
  OPEN_STATUSES,
  viewFilters,
} from "./delivery-list.filters";
import {
  firstPickupLateral,
  latestRequestLateral,
  nextStopLateral,
  todayRange,
  trackingSignalLateral,
} from "./delivery-list.joins";
import type {
  DeliveryListFilters,
  DeliveryListQuery,
  DeliveryStatusCounts,
  DeliveryTodayCounts,
} from "./dto/delivery-list.dto";

/**
 * One tenant's paginated delivery list with per-status, attention and today
 * counts. Next-stop filters and the Needs attention rules are evaluated in
 * SQL, so every view paginates and counts correctly.
 */
@Injectable()
export class DeliveryListRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>,
    private readonly rows: DeliveryListRowsRepository
  ) {}

  /**
   * The joins and filters behind one list query: the view, search, customer
   * and next-stop filters plus the Needs attention rules, for this repository
   * and others (the live-positions map) that must select the same deliveries.
   * Join every lateral with `leftJoinLateral(lateral, sql\`true\`)`.
   */
  async scope(
    organizationId: string,
    viewerId: string,
    customerScope: CustomerScope,
    query: DeliveryListFilters
  ) {
    const { tx } = this.txHost;
    const timeZone = await this.findTimeZone(organizationId);
    const nextStop = nextStopLateral(tx);
    const firstPickup = firstPickupLateral(tx);
    const latestRequest = latestRequestLateral(tx);
    const trackingSignal = trackingSignalLateral(tx);

    const attention = attentionConditions({
      firstPickup,
      latestRequest,
      nextStop,
      trackingSignal,
      viewerId,
    });

    // Status and attention counts follow search, customer and carrier, not the view,
    // so each view label can show what it would yield.
    const baseFilter = this.baseFilter(organizationId, customerScope, query);

    const listFilter = and(
      baseFilter,
      ...viewFilters(query, nextStop, timeZone),
      attentionFilter(query.view, attention)
    );

    return {
      attention,
      baseFilter,
      firstPickup,
      latestRequest,
      listFilter,
      nextStop,
      timeZone,
      trackingSignal,
    };
  }

  async list(
    organizationId: string,
    viewerId: string,
    customerScope: CustomerScope,
    query: DeliveryListQuery
  ) {
    const { tx } = this.txHost;

    const {
      attention,
      baseFilter,
      firstPickup,
      latestRequest,
      listFilter,
      nextStop,
      timeZone,
      trackingSignal,
    } = await this.scope(organizationId, viewerId, customerScope, query);

    const [deliveryRows, counts, statusCountRows, today] = await Promise.all([
      tx
        .select({
          delivery: deliveries,
          customer: {
            id: customers.id,
            name: customers.name,
            archivedAt: customers.archivedAt,
          },
          carrier: {
            id: carriers.id,
            name: carriers.name,
            mcNumber: carriers.mcNumber,
            status: carriers.status,
            archivedAt: carriers.archivedAt,
          },
          rosterDriver: {
            id: rosterDrivers.id,
            name: rosterDrivers.name,
            archivedAt: rosterDrivers.archivedAt,
          },
          attention: attentionFlags(attention),
          nextStopStart: nextStop.appointmentStart,
          nextStopEnd: nextStop.appointmentEnd,
          remainingDistanceMeters: routedDistanceMeters(
            trackingSignal,
            nextStop
          ),
          etaAt: projectedEtaAt(trackingSignal, nextStop),
          etaBasedOnAt: etaBasedOnAt(trackingSignal, nextStop),
          progressMayBeStale: progressMayBeStale(trackingSignal, nextStop),
          firstPickupStart: firstPickup.appointmentStart,
          lastSignalAt: trackingSignal.lastSignalAt,
          routeOffSince: currentRouteOffSince(trackingSignal, nextStop),
          stationarySince: trackingSignal.stationarySince,
          stationaryLatitude: trackingSignal.stationaryLatitude,
          stationaryLongitude: trackingSignal.stationaryLongitude,
          stationaryPointAt: trackingSignal.stationaryPointAt,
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
        .leftJoin(
          rosterDrivers,
          and(
            eq(rosterDrivers.organizationId, deliveries.organizationId),
            eq(rosterDrivers.id, deliveries.rosterDriverId)
          )
        )
        .leftJoinLateral(nextStop, sql`true`)
        .leftJoinLateral(firstPickup, sql`true`)
        .leftJoinLateral(latestRequest, sql`true`)
        .leftJoinLateral(trackingSignal, sql`true`)
        .where(listFilter)
        .orderBy(
          ...listOrder(
            query,
            { firstPickup, nextStop, trackingSignal },
            attention
          )
        )
        .limit(query.pageSize)
        .offset((query.page - 1) * query.pageSize),

      tx
        .select({
          total: countWhere(listFilter),
          attentionCount: countWhere(needsAttention(attention)),
          snoozedCount: countWhere(snoozedAttention(attention)),
          closeOutCount: countWhere(needsCloseOut(attention)),
        })
        .from(deliveries)
        .leftJoinLateral(nextStop, sql`true`)
        .leftJoinLateral(firstPickup, sql`true`)
        .leftJoinLateral(latestRequest, sql`true`)
        .leftJoinLateral(trackingSignal, sql`true`)
        .where(baseFilter),

      tx
        .select({
          status: deliveries.status,
          count: sql<number>`count(*)`.mapWith(Number),
        })
        .from(deliveries)
        .where(baseFilter)
        .groupBy(deliveries.status),

      this.todayCounts(organizationId, customerScope, timeZone),
    ]);

    const meta = {
      attentionCount: counts[0]?.attentionCount ?? 0,
      closeOutCount: counts[0]?.closeOutCount ?? 0,
      snoozedCount: counts[0]?.snoozedCount ?? 0,
      statusCounts: toStatusCounts(statusCountRows),
      today,
      total: counts[0]?.total ?? 0,
    };

    if (deliveryRows.length === 0) {
      return { ...meta, data: [] };
    }

    const rowDetails = await this.rows.describe(
      organizationId,
      deliveryRows.map(({ delivery }) => delivery.id)
    );

    const now = Date.now();

    const listItems = deliveryRows.map((row) =>
      toDeliveryListItem(row, rowDetails(row.delivery.id), now)
    );

    return { ...meta, data: listItems };
  }

  private baseFilter(
    organizationId: string,
    customerScope: CustomerScope,
    query: DeliveryListFilters
  ) {
    const filters: (SQL | undefined)[] = [
      eq(deliveries.organizationId, organizationId),
      customerInScope(customerScope, deliveries.customerId),
      query.customerId
        ? eq(deliveries.customerId, query.customerId)
        : undefined,
      query.carrierId ? eq(deliveries.carrierId, query.carrierId) : undefined,
      query.rosterDriverId
        ? eq(deliveries.rosterDriverId, query.rosterDriverId)
        : undefined,
      query.ownDriversOnly ? isNotNull(deliveries.rosterDriverId) : undefined,
    ];

    if (query.search) {
      filters.push(this.searchFilter(organizationId, query.search));
    }

    return and(...filters);
  }

  /**
   * What a search term finds a delivery by: its load number, its customer's
   * name, its customer reference (the PO number), a current stop's location
   * name or city, its roster driver's name, its truck or trailer number, or
   * the email of a driver request sent for it. `baseFilter` adds the
   * organization and customer scope around this.
   */
  private searchFilter(organizationId: string, search: string) {
    const { tx } = this.txHost;

    const matchingCustomers = tx
      .select({ id: customers.id })
      .from(customers)
      .where(
        and(
          eq(customers.organizationId, organizationId),
          containsText(customers.name, search)
        )
      );

    // A stop has no organization column; its delivery supplies one, so the
    // text match reads this organization's stops rather than every tenant's.
    const matchingStops = tx
      .select({ deliveryId: deliveryStops.deliveryId })
      .from(deliveryStops)
      .innerJoin(deliveries, eq(deliveries.id, deliveryStops.deliveryId))
      .where(
        and(
          eq(deliveries.organizationId, organizationId),
          isNull(deliveryStops.archivedAt),
          or(
            containsText(deliveryStops.locationName, search),
            containsText(deliveryStops.city, search)
          )
        )
      );

    const matchingRosterDrivers = tx
      .select({ id: rosterDrivers.id })
      .from(rosterDrivers)
      .where(
        and(
          eq(rosterDrivers.organizationId, organizationId),
          containsText(rosterDrivers.name, search)
        )
      );

    const matchingRequests = tx
      .select({ deliveryId: driverRequests.deliveryId })
      .from(driverRequests)
      .where(containsText(driverRequests.email, search));

    return or(
      containsText(deliveries.loadNumber, search),
      inArray(deliveries.customerId, matchingCustomers),
      containsText(deliveries.customerReference, search),
      inArray(deliveries.id, matchingStops),
      inArray(deliveries.rosterDriverId, matchingRosterDrivers),
      containsText(deliveries.truckNumber, search),
      containsText(deliveries.trailerNumber, search),
      inArray(deliveries.id, matchingRequests)
    );
  }

  /** Open deliveries' next stops, counted for today in `timeZone`. */
  private async todayCounts(
    organizationId: string,
    customerScope: CustomerScope,
    timeZone: string
  ): Promise<DeliveryTodayCounts> {
    const nextStop = nextStopLateral(this.txHost.tx);
    const { start, end } = todayRange(timeZone);

    const startsToday = and(
      gte(nextStop.appointmentStart, start),
      lt(nextStop.appointmentStart, end)
    );

    const [counts] = await this.txHost.tx
      .select({
        pickups: countWhere(and(startsToday, eq(nextStop.type, "pickup"))),
        drops: countWhere(and(startsToday, eq(nextStop.type, "dropoff"))),
        onSite: countWhere(
          and(eq(deliveries.status, "active"), isNotNull(nextStop.arrivedAt))
        ),
        // The same rule as Needs attention's "late".
        late: countWhere(
          and(
            isNotNull(nextStop.appointmentEnd),
            lt(nextStop.appointmentEnd, sql`now()`),
            sql`${nextStop.arrivedAt} IS NULL`
          )
        ),
      })
      .from(deliveries)
      .innerJoinLateral(nextStop, sql`true`)
      .where(
        and(
          eq(deliveries.organizationId, organizationId),
          customerInScope(customerScope, deliveries.customerId),
          inArray(deliveries.status, OPEN_STATUSES)
        )
      );

    return counts ?? { drops: 0, late: 0, onSite: 0, pickups: 0 };
  }

  private async findTimeZone(organizationId: string) {
    const [organization] = await this.txHost.tx
      .select({ timeZone: organizations.timeZone })
      .from(organizations)
      .where(eq(organizations.id, organizationId))
      .limit(1);

    // The column is NOT NULL with a default; a missing row lists nothing anyway.
    return organization?.timeZone ?? "UTC";
  }
}

function toStatusCounts(
  rows: { status: Delivery["status"]; count: number }[]
): DeliveryStatusCounts {
  const counts: DeliveryStatusCounts = {
    active: 0,
    awaiting_driver: 0,
    cancelled: 0,
    completed: 0,
    draft: 0,
  };

  for (const row of rows) {
    counts[row.status] = row.count;
  }

  return counts;
}
