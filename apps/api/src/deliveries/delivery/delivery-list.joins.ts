import type { TransactionHost } from "@nestjs-cls/transactional";
import { and, asc, desc, eq, isNull, sql } from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import {
  deliveries,
  deliveryStops,
  deliveryTrackingSessions,
  driverRequests,
} from "@/core/database/schemas";

type Tx = TransactionHost<DrizzleTransactionAdapter>["tx"];

/*
 * Per-delivery facts the list filters, sorts and explains by. Each is a
 * LATERAL subquery correlated to `deliveries`, so Postgres reads one
 * delivery's rows through its index instead of scanning every tenant's.
 * Join with `leftJoinLateral(subquery, sql\`true\`)`.
 */

/** The first current stop not yet departed, in plan order. */
export function nextStopLateral(tx: Tx) {
  return tx
    .select({
      id: deliveryStops.id,
      type: deliveryStops.type,
      locationName: deliveryStops.locationName,
      position: deliveryStops.position,
      appointmentStart: deliveryStops.appointmentStart,
      appointmentEnd: deliveryStops.appointmentEnd,
      arrivedAt: deliveryStops.arrivedAt,
      latitude: deliveryStops.latitude,
      longitude: deliveryStops.longitude,
    })
    .from(deliveryStops)
    .where(
      and(
        eq(deliveryStops.deliveryId, deliveries.id),
        isNull(deliveryStops.archivedAt),
        isNull(deliveryStops.departedAt)
      )
    )
    .orderBy(asc(deliveryStops.position))
    .limit(1)
    .as("next_stop");
}

export type NextStop = ReturnType<typeof nextStopLateral>;

/** The first current pickup, in plan order. */
export function firstPickupLateral(tx: Tx) {
  return tx
    .select({ appointmentStart: deliveryStops.appointmentStart })
    .from(deliveryStops)
    .where(
      and(
        eq(deliveryStops.deliveryId, deliveries.id),
        isNull(deliveryStops.archivedAt),
        eq(deliveryStops.type, "pickup")
      )
    )
    .orderBy(asc(deliveryStops.position))
    .limit(1)
    .as("first_pickup");
}

export type FirstPickup = ReturnType<typeof firstPickupLateral>;

/** The most recent driver request, whatever its state. */
export function latestRequestLateral(tx: Tx) {
  return tx
    .select({
      id: driverRequests.id,
      email: driverRequests.email,
      state: driverRequests.state,
      expiresAt: driverRequests.expiresAt,
    })
    .from(driverRequests)
    .where(eq(driverRequests.deliveryId, deliveries.id))
    .orderBy(desc(driverRequests.createdAt), desc(driverRequests.id))
    .limit(1)
    .as("latest_request");
}

export type LatestRequest = ReturnType<typeof latestRequestLateral>;

/**
 * The open tracking session's last sign of life (its latest point, or its
 * start while it has none) and its stored route to the next stop.
 */
export function trackingSignalLateral(tx: Tx) {
  return tx
    .select({
      // Qualified by hand: Drizzle renders bare column names here, which the
      // inner query would resolve against the points table instead.
      lastSignalAt: sql<Date>`coalesce(
        (SELECT max(p.captured_at) FROM delivery_tracking_points p
          WHERE p.session_id = delivery_tracking_sessions.id),
        delivery_tracking_sessions.server_started_at
      )`
        .mapWith(deliveryTrackingSessions.serverStartedAt)
        .as("last_signal_at"),
      // The stored route and visit check, for the ETA rules and exposure.
      remainingStopId: deliveryTrackingSessions.remainingStopId,
      remainingStopLatitude: deliveryTrackingSessions.remainingStopLatitude,
      remainingStopLongitude: deliveryTrackingSessions.remainingStopLongitude,
      remainingPointAt: deliveryTrackingSessions.remainingPointAt,
      remainingDistanceMeters: deliveryTrackingSessions.remainingDistanceMeters,
      remainingDurationSeconds:
        deliveryTrackingSessions.remainingDurationSeconds,
      unmarkedVisitStopId: deliveryTrackingSessions.unmarkedVisitStopId,
      unmarkedVisitPointAt: deliveryTrackingSessions.unmarkedVisitPointAt,
      routePathStopId: deliveryTrackingSessions.routePathStopId,
      routeOffSince: deliveryTrackingSessions.routeOffSince,
      stationarySince: deliveryTrackingSessions.stationarySince,
      stationaryLatitude: deliveryTrackingSessions.stationaryLatitude,
      stationaryLongitude: deliveryTrackingSessions.stationaryLongitude,
      stationaryPointAt: deliveryTrackingSessions.stationaryPointAt,
    })
    .from(deliveryTrackingSessions)
    .where(
      and(
        eq(deliveryTrackingSessions.deliveryId, deliveries.id),
        isNull(deliveryTrackingSessions.endedAt)
      )
    )
    .orderBy(desc(deliveryTrackingSessions.serverStartedAt))
    .limit(1)
    .as("tracking_signal");
}

export type TrackingSignal = ReturnType<typeof trackingSignalLateral>;

/**
 * Start and end of the current calendar day in `timeZone`, as instants.
 * Computed in Postgres so DST days (23 or 25 hours) come out right.
 */
export function todayRange(timeZone: string) {
  const localMidnight = sql`date_trunc('day', now() AT TIME ZONE ${timeZone})`;

  return {
    start: sql`(${localMidnight}) AT TIME ZONE ${timeZone}`,
    end: sql`(${localMidnight} + interval '1 day') AT TIME ZONE ${timeZone}`,
  };
}

/**
 * Start and end of the calendar day `day` ("2026-12-04") in `timeZone`, as
 * instants. Computed in Postgres so DST days (23 or 25 hours) come out right.
 */
export function dayRange(day: string, timeZone: string) {
  const localMidnight = sql`${day}::date::timestamp`;

  return {
    start: sql`(${localMidnight}) AT TIME ZONE ${timeZone}`,
    end: sql`(${localMidnight} + interval '1 day') AT TIME ZONE ${timeZone}`,
  };
}
