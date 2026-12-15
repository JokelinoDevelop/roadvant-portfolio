import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import { and, desc, eq, isNull, sql } from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import {
  deliveries,
  deliveryStops,
  deliveryTrackingPoints,
  deliveryTrackingSessions,
} from "@/core/database/schemas";
import type { CustomerScope } from "@/teams/customer-scope/customer-scope";

import { DeliveryListRepository } from "./delivery-list.repository";
import type { DeliveryListFilters } from "./dto/delivery-list.dto";

/** A board beyond this many trucks stops being readable; the newest win. */
export const MAX_LIVE_POSITIONS = 500;

/** Loads whose planned stops the board draws when no truck reports; the latest updated win. */
export const MAX_PLANNED_STOP_DELIVERIES = 200;

/**
 * Where each tracked delivery's driver was last seen, for the map board.
 * Selects the same deliveries as the list for the same filters, narrowed to
 * active ones with an open tracking session that has saved a point.
 */
@Injectable()
export class DeliveryLivePositionsRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>,
    private readonly list: DeliveryListRepository
  ) {}

  async findLatest(
    organizationId: string,
    viewerId: string,
    customerScope: CustomerScope,
    filters: DeliveryListFilters
  ) {
    const { tx } = this.txHost;

    const scope = await this.list.scope(
      organizationId,
      viewerId,
      customerScope,
      filters
    );

    const latestPoint = tx
      .select({
        latitude: deliveryTrackingPoints.latitude,
        longitude: deliveryTrackingPoints.longitude,
        capturedAt: deliveryTrackingPoints.capturedAt,
      })
      .from(deliveryTrackingPoints)
      .innerJoin(
        deliveryTrackingSessions,
        eq(deliveryTrackingSessions.id, deliveryTrackingPoints.sessionId)
      )
      .where(
        and(
          eq(deliveryTrackingSessions.deliveryId, deliveries.id),
          eq(
            deliveryTrackingSessions.organizationId,
            deliveries.organizationId
          ),
          isNull(deliveryTrackingSessions.endedAt)
        )
      )
      .orderBy(desc(deliveryTrackingPoints.capturedAt))
      .limit(1)
      .as("latest_point");

    return tx
      .select({
        deliveryId: deliveries.id,
        loadNumber: deliveries.loadNumber,
        latitude: latestPoint.latitude,
        longitude: latestPoint.longitude,
        capturedAt: latestPoint.capturedAt,
        stationarySince: scope.trackingSignal.stationarySince,
        stationaryLatitude: scope.trackingSignal.stationaryLatitude,
        stationaryLongitude: scope.trackingSignal.stationaryLongitude,
        stationaryPointAt: scope.trackingSignal.stationaryPointAt,
      })
      .from(deliveries)
      .leftJoinLateral(scope.nextStop, sql`true`)
      .leftJoinLateral(scope.firstPickup, sql`true`)
      .leftJoinLateral(scope.latestRequest, sql`true`)
      .leftJoinLateral(scope.trackingSignal, sql`true`)
      .innerJoinLateral(latestPoint, sql`true`)
      .where(and(scope.listFilter, eq(deliveries.status, "active")))
      .orderBy(desc(latestPoint.capturedAt), desc(deliveries.id))
      .limit(MAX_LIVE_POSITIONS);
  }

  /**
   * The geocoded current stops of the deliveries the filters select, in any
   * status, so the board can frame the loads in view when no truck reports.
   * The matched deliveries are already scoped to the organization.
   */
  async findPlannedStops(
    organizationId: string,
    viewerId: string,
    customerScope: CustomerScope,
    filters: DeliveryListFilters
  ) {
    const { tx } = this.txHost;

    const scope = await this.list.scope(
      organizationId,
      viewerId,
      customerScope,
      filters
    );

    const matched = tx
      .select({
        deliveryId: sql<string>`${deliveries.id}`.as("matched_delivery_id"),
        loadNumber: sql<string>`${deliveries.loadNumber}`.as(
          "matched_load_number"
        ),
        updatedAt: sql<Date>`${deliveries.updatedAt}`.as("matched_updated_at"),
      })
      .from(deliveries)
      .leftJoinLateral(scope.nextStop, sql`true`)
      .leftJoinLateral(scope.firstPickup, sql`true`)
      .leftJoinLateral(scope.latestRequest, sql`true`)
      .leftJoinLateral(scope.trackingSignal, sql`true`)
      .where(scope.listFilter)
      .orderBy(desc(deliveries.updatedAt), desc(deliveries.id))
      .limit(MAX_PLANNED_STOP_DELIVERIES)
      .as("matched");

    return tx
      .select({
        deliveryId: matched.deliveryId,
        loadNumber: matched.loadNumber,
        stopId: deliveryStops.id,
        position: deliveryStops.position,
        type: deliveryStops.type,
        latitude: sql<number>`${deliveryStops.latitude}`,
        longitude: sql<number>`${deliveryStops.longitude}`,
      })
      .from(matched)
      .innerJoin(
        deliveryStops,
        and(
          eq(deliveryStops.deliveryId, matched.deliveryId),
          isNull(deliveryStops.archivedAt),
          eq(deliveryStops.geocodeStatus, "resolved")
        )
      )
      .orderBy(
        desc(matched.updatedAt),
        matched.deliveryId,
        deliveryStops.position
      );
  }
}
