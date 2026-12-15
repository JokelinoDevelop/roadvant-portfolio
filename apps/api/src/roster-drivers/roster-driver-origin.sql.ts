import type { TransactionHost } from "@nestjs-cls/transactional";
import { and, desc, eq, gte, isNull, sql } from "drizzle-orm";
import type { SQL, SQLWrapper } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import type { Geography } from "@/core/database/geography";
import {
  deliveries,
  deliveryStops,
  deliveryTrackingSessions,
  rosterDrivers,
} from "@/core/database/schemas";
import { projectedEtaAt } from "@/deliveries/delivery/delivery-eta.sql";

import type { RosterDriverAvailabilityLaterals } from "./roster-driver-availability.sql";

type Tx = TransactionHost<DrizzleTransactionAdapter>["tx"];

/** A completed load older than this no longer says where the driver is. */
export const RECENT_DROP_MAX_AGE_DAYS = 5;

/**
 * Where a driver is ranked from, in order: the end of the load they are on,
 * the drop of their most recently completed load, their home base.
 */
export const DRIVER_ORIGIN_KINDS = [
  "current_load_end",
  "last_drop",
  "home_base",
  "unknown",
] as const;

export type DriverOriginKind = (typeof DRIVER_ORIGIN_KINDS)[number];

/** The stop columns these rules read, from an aliased `delivery_stops`. */
type StopColumns = {
  deliveryId: SQLWrapper;
  archivedAt: SQLWrapper;
  departedAt: SQLWrapper;
  position: SQLWrapper;
};

/** Current stops of `deliveryId`; ordered by position descending, the first is the final stop. */
function currentStopsOf(stop: StopColumns, deliveryId: SQLWrapper): SQL {
  return sql`(${stop.deliveryId} = ${deliveryId} AND ${stop.archivedAt} IS NULL)`;
}

/** The final stop is the load's next stop: not departed, and every stop before it is. */
function isNextStop(finalStop: StopColumns) {
  return sql`(${finalStop.departedAt} IS NULL AND NOT EXISTS (
    SELECT 1 FROM ${deliveryStops} earlier
    WHERE earlier.delivery_id = ${finalStop.deliveryId}
      AND earlier.archived_at IS NULL
      AND earlier.departed_at IS NULL
      AND earlier.position < ${finalStop.position}))`;
}

/** Never earlier than now; null stays unknown (`greatest` would turn it into now). */
function notBeforeNow(instant: SQL) {
  return sql`CASE WHEN ${instant} IS NULL THEN NULL ELSE greatest(${instant}, now()) END`;
}

/**
 * Lateral subqueries that say where each roster driver will be free and
 * when, joined after {@link rosterDriverAvailabilityLaterals} beside a
 * `roster_drivers` row. The candidates ranking reads origins only through
 * these, so every reader applies the same rules.
 *
 * - **Current load end**: the final stop of the load they are on. They are
 *   free at its ETA while it is the next stop and an ETA is known (the
 *   deliveries' ETA rule), otherwise at the end of its appointment window.
 * - **Last drop**: the final stop of their most recently completed load,
 *   completed within {@link RECENT_DROP_MAX_AGE_DAYS} days.
 *
 * A final stop without coordinates gives no origin; the next rule applies.
 */
export function rosterDriverOriginLaterals(
  tx: Tx,
  { currentLoad }: RosterDriverAvailabilityLaterals
) {
  const currentFinalStop = alias(deliveryStops, "current_final_stop");

  const currentEta = projectedEtaAt(deliveryTrackingSessions, {
    id: currentFinalStop.id,
    arrivedAt: currentFinalStop.arrivedAt,
    latitude: currentFinalStop.latitude,
    longitude: currentFinalStop.longitude,
  });

  const currentLoadEnd = tx
    .select({
      position: sql<Geography | null>`${currentFinalStop.geoPosition}`.as(
        "current_end_position"
      ),
      city: sql<string | null>`${currentFinalStop.city}`.as("current_end_city"),
      region: sql<string | null>`${currentFinalStop.region}`.as(
        "current_end_region"
      ),
      freeAt: sql<Date | null>`${notBeforeNow(
        sql`coalesce(CASE WHEN ${isNextStop(currentFinalStop)} THEN ${currentEta} END, ${currentFinalStop.appointmentEnd})`
      )}`
        .mapWith(deliveryStops.appointmentEnd)
        .as("current_end_free_at"),
    })
    .from(currentFinalStop)
    // The current assignment's open session: its route is the one to trust.
    .leftJoin(
      deliveryTrackingSessions,
      and(
        sql`${deliveryTrackingSessions.requestId} = ${currentLoad.requestId}`,
        isNull(deliveryTrackingSessions.endedAt)
      )
    )
    .where(currentStopsOf(currentFinalStop, currentLoad.deliveryId))
    .orderBy(desc(currentFinalStop.position))
    .limit(1)
    .as("current_load_end");

  const lastDropStop = alias(deliveryStops, "last_drop_stop");

  const lastDrop = tx
    .select({
      position: sql<Geography | null>`${lastDropStop.geoPosition}`.as(
        "last_drop_position"
      ),
      city: sql<string | null>`${lastDropStop.city}`.as("last_drop_city"),
      region: sql<string | null>`${lastDropStop.region}`.as("last_drop_region"),
      at: sql<Date | null>`coalesce(${lastDropStop.departedAt}, ${deliveries.completedAt})`
        .mapWith(deliveries.completedAt)
        .as("last_drop_at"),
    })
    .from(deliveries)
    .leftJoin(
      lastDropStop,
      and(
        eq(lastDropStop.deliveryId, deliveries.id),
        isNull(lastDropStop.archivedAt),
        sql`${lastDropStop.position} = (
          SELECT max(final.position) FROM ${deliveryStops} final
          WHERE final.delivery_id = ${deliveries.id} AND final.archived_at IS NULL)`
      )
    )
    .where(
      and(
        eq(deliveries.organizationId, rosterDrivers.organizationId),
        eq(deliveries.rosterDriverId, rosterDrivers.id),
        eq(deliveries.status, "completed"),
        gte(
          deliveries.completedAt,
          sql`now() - make_interval(days => ${RECENT_DROP_MAX_AGE_DAYS})`
        )
      )
    )
    .orderBy(desc(deliveries.completedAt), desc(deliveries.id))
    .limit(1)
    .as("last_drop");

  return { currentLoad, currentLoadEnd, lastDrop };
}

export type RosterDriverOriginLaterals = ReturnType<
  typeof rosterDriverOriginLaterals
>;

/**
 * The columns a query selects to describe a driver's origin, live position
 * and free-at time. `originPosition` is for distance in SQL; latitude and
 * longitude are for the map.
 */
export function originColumns(
  { currentLoad, currentLoadEnd, lastDrop }: RosterDriverOriginLaterals,
  status: SQL<string>
) {
  const onLoad = sql`${status} = 'on_load'`;
  const fromCurrentLoad = sql`(${onLoad} AND ${currentLoadEnd.position} IS NOT NULL)`;
  const fromLastDrop = sql`${lastDrop.position} IS NOT NULL`;
  const fromHomeBase = sql`${rosterDrivers.homePosition} IS NOT NULL`;

  const pick = <T>(current: SQLWrapper, drop: SQLWrapper, home: SQLWrapper) =>
    sql<T>`CASE WHEN ${fromCurrentLoad} THEN ${current} WHEN ${fromLastDrop} THEN ${drop} WHEN ${fromHomeBase} THEN ${home} END`;

  const originPosition = pick<Geography | null>(
    currentLoadEnd.position,
    lastDrop.position,
    rosterDrivers.homePosition
  );

  return {
    originKind: sql<DriverOriginKind>`CASE WHEN ${fromCurrentLoad} THEN 'current_load_end' WHEN ${fromLastDrop} THEN 'last_drop' WHEN ${fromHomeBase} THEN 'home_base' ELSE 'unknown' END`,
    originPosition,
    originLatitude: sql<number | null>`ST_Y(${originPosition}::geometry)`,
    originLongitude: sql<number | null>`ST_X(${originPosition}::geometry)`,
    originCity: pick<string | null>(
      currentLoadEnd.city,
      lastDrop.city,
      rosterDrivers.homeCity
    ),
    originRegion: pick<string | null>(
      currentLoadEnd.region,
      lastDrop.region,
      rosterDrivers.homeRegion
    ),
    originAt:
      sql<Date | null>`CASE WHEN ${fromCurrentLoad} THEN ${currentLoadEnd.freeAt} WHEN ${fromLastDrop} THEN ${lastDrop.at} END`.mapWith(
        deliveries.completedAt
      ),
    livePositionAt: currentLoad.lastLocationAt,
    liveLatitude: sql<
      number | null
    >`ST_Y(${currentLoad.livePosition}::geometry)`,
    liveLongitude: sql<
      number | null
    >`ST_X(${currentLoad.livePosition}::geometry)`,
    availableAt:
      sql<Date | null>`CASE WHEN ${onLoad} THEN ${currentLoadEnd.freeAt} ELSE now() END`.mapWith(
        deliveries.completedAt
      ),
  };
}
