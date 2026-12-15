import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import { EARTH_RADIUS_METERS } from "@roadvant/shared/geo-distance";
import {
  and,
  asc,
  between,
  desc,
  eq,
  gte,
  isNull,
  lt,
  lte,
  max,
  min,
  ne,
  or,
  sql,
} from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import {
  deliveryStops,
  deliveryTrackingPoints,
  deliveryTrackingSessions,
  organizations,
} from "@/core/database/schemas";

import { STOP_RADIUS_METERS } from "../tracking/trip-summary/trip-movement";
import type { MovementSample } from "../tracking/trip-summary/trip-movement";
import type { Position } from "./unmarked-visit";

/** Meters per degree of latitude on the sphere `haversineMeters` uses. */
const METERS_PER_DEGREE_LATITUDE = (EARTH_RADIUS_METERS * Math.PI) / 180;

/** Widens the box past the radius, for the longitude scale changing within it. */
const BOX_PADDING = 1.01;

/** A routing run's result, stored all or nothing. */
export type RemainingRoute = {
  /** The stop routed to, and the location it was routed to. */
  stopId: string;
  stopLatitude: number;
  stopLongitude: number;
  /** Capture time of the point routed from. */
  pointAt: Date;
  distanceMeters: number;
  durationSeconds: number;
};

/** A stop the driver visited without tapping arrival, and the point that showed it. */
export type UnmarkedVisit = { stopId: string; pointAt: Date };

@Injectable()
export class RemainingDistanceRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  /**
   * The delivery's open tracking session with its latest point, the next
   * stop (the first not yet departed) in plan order, and the latest
   * departure from a stop planned before it. Null without an open session or
   * before its first point.
   */
  async findRouteTarget(deliveryId: string) {
    const [session] = await this.txHost.tx
      .select({
        id: deliveryTrackingSessions.id,
        autoStopProgressEnabled: organizations.autoStopProgressEnabled,
      })
      .from(deliveryTrackingSessions)
      .innerJoin(
        organizations,
        eq(organizations.id, deliveryTrackingSessions.organizationId)
      )
      .where(
        and(
          eq(deliveryTrackingSessions.deliveryId, deliveryId),
          isNull(deliveryTrackingSessions.endedAt)
        )
      )
      .orderBy(desc(deliveryTrackingSessions.serverStartedAt))
      .limit(1);

    if (!session) {
      return null;
    }

    const [latestPoint] = await this.txHost.tx
      .select({
        latitude: deliveryTrackingPoints.latitude,
        longitude: deliveryTrackingPoints.longitude,
        capturedAt: deliveryTrackingPoints.capturedAt,
      })
      .from(deliveryTrackingPoints)
      .where(eq(deliveryTrackingPoints.sessionId, session.id))
      .orderBy(
        desc(deliveryTrackingPoints.capturedAt),
        desc(deliveryTrackingPoints.id)
      )
      .limit(1);

    if (!latestPoint) {
      return null;
    }

    const [nextStop] = await this.txHost.tx
      .select({
        id: deliveryStops.id,
        position: deliveryStops.position,
        latitude: deliveryStops.latitude,
        longitude: deliveryStops.longitude,
      })
      .from(deliveryStops)
      .where(
        and(
          eq(deliveryStops.deliveryId, deliveryId),
          isNull(deliveryStops.archivedAt),
          isNull(deliveryStops.departedAt)
        )
      )
      .orderBy(asc(deliveryStops.position))
      .limit(1);

    if (!nextStop) {
      return {
        sessionId: session.id,
        autoStopProgressEnabled: session.autoStopProgressEnabled,
        latestPoint,
        nextStop: null,
        lastDepartureAt: null,
      };
    }

    // Dwells before an earlier stop's departure belong to that stop, even one
    // at the same place. A later stop departed out of order does not count.
    const [previous] = await this.txHost.tx
      .select({ departedAt: max(deliveryStops.departedAt) })
      .from(deliveryStops)
      .where(
        and(
          eq(deliveryStops.deliveryId, deliveryId),
          isNull(deliveryStops.archivedAt),
          lt(deliveryStops.position, nextStop.position)
        )
      );

    return {
      sessionId: session.id,
      autoStopProgressEnabled: session.autoStopProgressEnabled,
      latestPoint,
      nextStop,
      lastDepartureAt: previous?.departedAt ?? null,
    };
  }

  /**
   * The session's points from the first one near `stop` captured at or after
   * `since` (all of the session when null), in capture order, as trip
   * movement reads them; none when no point came near. Any visit to the stop
   * starts with such a point, so earlier ones are never read; a driver still
   * on the way costs one indexed range read of this leg's points, filtered in
   * the database.
   */
  async findVisitSamples(
    sessionId: string,
    stop: Position,
    since: Date | null
  ): Promise<MovementSample[]> {
    // A box around the stop's radius; it contains every point within it.
    const latitudeDelta =
      (STOP_RADIUS_METERS * BOX_PADDING) / METERS_PER_DEGREE_LATITUDE;

    const longitudeDelta =
      latitudeDelta / Math.max(Math.cos((stop.latitude * Math.PI) / 180), 0.01);

    const [firstNear] = await this.txHost.tx
      .select({ capturedAt: min(deliveryTrackingPoints.capturedAt) })
      .from(deliveryTrackingPoints)
      .where(
        and(
          eq(deliveryTrackingPoints.sessionId, sessionId),
          since ? gte(deliveryTrackingPoints.capturedAt, since) : undefined,
          between(
            deliveryTrackingPoints.latitude,
            stop.latitude - latitudeDelta,
            stop.latitude + latitudeDelta
          ),
          between(
            deliveryTrackingPoints.longitude,
            stop.longitude - longitudeDelta,
            stop.longitude + longitudeDelta
          )
        )
      );

    if (!firstNear?.capturedAt) {
      return [];
    }

    return this.findSamplesSince(sessionId, firstNear.capturedAt);
  }

  private findSamplesSince(
    sessionId: string,
    since: Date
  ): Promise<MovementSample[]> {
    return this.txHost.tx
      .select({
        sessionId: deliveryTrackingPoints.sessionId,
        capturedAt: deliveryTrackingPoints.capturedAt,
        latitude: deliveryTrackingPoints.latitude,
        longitude: deliveryTrackingPoints.longitude,
        accuracy: deliveryTrackingPoints.accuracy,
      })
      .from(deliveryTrackingPoints)
      .where(
        and(
          eq(deliveryTrackingPoints.sessionId, sessionId),
          gte(deliveryTrackingPoints.capturedAt, since)
        )
      )
      .orderBy(
        asc(deliveryTrackingPoints.capturedAt),
        asc(deliveryTrackingPoints.id)
      );
  }

  /**
   * True while the delivery has an open tracking session, the only kind a
   * next-stop refresh can update.
   */
  /** The open session's last routed drive time to its stop (null: none); null without a session. */
  async findOpenSessionEta(deliveryId: string) {
    const [session] = await this.txHost.tx
      .select({
        remainingDurationSeconds:
          deliveryTrackingSessions.remainingDurationSeconds,
      })
      .from(deliveryTrackingSessions)
      .where(
        and(
          eq(deliveryTrackingSessions.deliveryId, deliveryId),
          isNull(deliveryTrackingSessions.endedAt)
        )
      )
      .limit(1);

    return session ?? null;
  }

  /**
   * Stores the route to `stopId` (null: no route found), unless a later job
   * already moved on: the stop is no longer the delivery's next one, or a
   * route from a newer point to it is stored. Jobs on several instances can
   * finish out of order.
   */
  /** @returns whether the route was stored (the guards may skip it). */
  async recordRoute(
    sessionId: string,
    stopId: string,
    route: RemainingRoute | null
  ) {
    const stored = await this.txHost.tx
      .update(deliveryTrackingSessions)
      .set({
        remainingDistanceMeters: route?.distanceMeters ?? null,
        remainingDurationSeconds: route?.durationSeconds ?? null,
        remainingPointAt: route?.pointAt ?? null,
        remainingStopId: route?.stopId ?? null,
        remainingStopLatitude: route?.stopLatitude ?? null,
        remainingStopLongitude: route?.stopLongitude ?? null,
      })
      .where(
        and(
          eq(deliveryTrackingSessions.id, sessionId),
          isSessionNextStop(stopId),
          route
            ? or(
                isNull(deliveryTrackingSessions.remainingPointAt),
                ne(deliveryTrackingSessions.remainingStopId, stopId),
                lte(deliveryTrackingSessions.remainingPointAt, route.pointAt)
              )
            : undefined
        )
      )
      .returning({ id: deliveryTrackingSessions.id });

    return stored.length > 0;
  }

  /**
   * Stores the visit check made for `stopId` (null: no unmarked visit),
   * unless the stop is no longer the delivery's next one.
   */
  async recordUnmarkedVisit(
    sessionId: string,
    stopId: string,
    visit: UnmarkedVisit | null
  ) {
    await this.txHost.tx
      .update(deliveryTrackingSessions)
      .set({
        unmarkedVisitPointAt: visit?.pointAt ?? null,
        unmarkedVisitStopId: visit?.stopId ?? null,
      })
      .where(
        and(
          eq(deliveryTrackingSessions.id, sessionId),
          isSessionNextStop(stopId)
        )
      );
  }

  /** Clears the route and visit check: there is no next stop to place. */
  async clearNextStop(sessionId: string) {
    await this.txHost.tx
      .update(deliveryTrackingSessions)
      .set({
        remainingDistanceMeters: null,
        remainingDurationSeconds: null,
        remainingPointAt: null,
        remainingStopId: null,
        remainingStopLatitude: null,
        remainingStopLongitude: null,
        unmarkedVisitPointAt: null,
        unmarkedVisitStopId: null,
      })
      .where(eq(deliveryTrackingSessions.id, sessionId));
  }
}

/** `stopId` is still the updated session's delivery's next stop. */
function isSessionNextStop(stopId: string) {
  return sql`${stopId}::uuid = (
    SELECT s.id FROM delivery_stops s
    WHERE s.delivery_id = delivery_tracking_sessions.delivery_id
      AND s.archived_at IS NULL
      AND s.departed_at IS NULL
    ORDER BY s.position
    LIMIT 1
  )`;
}
