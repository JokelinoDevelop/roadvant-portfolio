import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import { and, asc, eq, isNull, sql } from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import { deliveries, deliveryStops } from "@/core/database/schemas";
import { GeocodeStatus } from "@/core/geocoding/geocodable-address";

import type { DrivingRoute } from "./driving-route";
import { routeKey } from "./route-key";

@Injectable()
export class DrivingDistanceRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  /** The delivery's stored distance and its current stops in plan order. */
  async findRouteState(deliveryId: string) {
    const [delivery] = await this.txHost.tx
      .select({
        drivingDistanceMeters: deliveries.drivingDistanceMeters,
        drivingDistanceRouteKey: deliveries.drivingDistanceRouteKey,
        drivingLegDistancesMeters: deliveries.drivingLegDistancesMeters,
        drivingDurationSeconds: deliveries.drivingDurationSeconds,
      })
      .from(deliveries)
      .where(eq(deliveries.id, deliveryId))
      .limit(1);

    if (!delivery) {
      return null;
    }

    const stops = await this.listCurrentStops(deliveryId);

    return {
      storedRouteKey: delivery.drivingDistanceRouteKey,
      // Routes stored before legs or drive time were recorded need one recompute.
      storedRouteIncomplete:
        delivery.drivingDistanceMeters !== null &&
        (delivery.drivingLegDistancesMeters === null ||
          delivery.drivingDurationSeconds === null),
      stops,
      awaitingGeocoding: stops.some(
        (stop) => stop.geocodeStatus === GeocodeStatus.Pending
      ),
    };
  }

  /**
   * Store a route (null when unknown) for `routeKey`, but only if that is
   * still the delivery's current route. The delivery row is locked so a stop
   * edit cannot interleave, and an older job finishing late never overwrites a
   * newer route's result.
   */
  recordIfCurrent(
    deliveryId: string,
    expectedRouteKey: string,
    route: DrivingRoute | null
  ) {
    return this.txHost.withTransaction(async () => {
      const [delivery] = await this.txHost.tx
        .select({ id: deliveries.id })
        .from(deliveries)
        .where(eq(deliveries.id, deliveryId))
        .for("update")
        .limit(1);

      if (!delivery) {
        return false;
      }

      const stops = await this.listCurrentStops(deliveryId);

      if (routeKey(stops) !== expectedRouteKey) {
        return false;
      }

      await this.txHost.tx
        .update(deliveries)
        .set({
          drivingDistanceMeters: route?.distanceMeters ?? null,
          drivingLegDistancesMeters: route?.legDistancesMeters ?? null,
          drivingDurationSeconds: route?.durationSeconds ?? null,
          drivingDistanceRouteKey: expectedRouteKey,
          updatedAt: sql`${deliveries.updatedAt}`,
        })
        .where(eq(deliveries.id, deliveryId));

      return true;
    });
  }

  /**
   * Open deliveries whose stops are all placed but whose stored distance does
   * not describe their current route: missed queue writes, routing enabled
   * after the fact, or seeded data. The SQL key mirrors `routeKey`; a rare
   * rounding mismatch only queues a job that finds nothing to do.
   */
  async findOpenDeliveriesNeedingDistance(limit: number) {
    const rows = await this.txHost.tx.execute<{ id: string }>(sql`
      SELECT d.id
      FROM ${deliveries} d
      JOIN ${deliveryStops} s ON s.delivery_id = d.id AND s.archived_at IS NULL
      WHERE d.status IN ('draft', 'awaiting_driver', 'active')
      GROUP BY d.id, d.driving_distance_route_key, d.driving_distance_meters,
        d.driving_leg_distances_meters, d.driving_duration_seconds, d.updated_at
      HAVING count(*) >= 2
        AND bool_and(s.geocode_status = 'resolved')
        AND (
          d.driving_distance_route_key IS DISTINCT FROM string_agg(
            to_char(round(s.longitude::numeric, 5), 'FM9990.00000') || ',' ||
            to_char(round(s.latitude::numeric, 5), 'FM9990.00000'),
            ';' ORDER BY s.position
          )
          OR (
            d.driving_distance_meters IS NOT NULL
            AND (
              d.driving_leg_distances_meters IS NULL
              OR d.driving_duration_seconds IS NULL
            )
          )
        )
      ORDER BY d.updated_at DESC
      LIMIT ${limit}
    `);

    return rows.rows.map((row) => row.id);
  }

  private listCurrentStops(deliveryId: string) {
    return this.txHost.tx
      .select({
        latitude: deliveryStops.latitude,
        longitude: deliveryStops.longitude,
        geocodeStatus: deliveryStops.geocodeStatus,
      })
      .from(deliveryStops)
      .where(
        and(
          eq(deliveryStops.deliveryId, deliveryId),
          isNull(deliveryStops.archivedAt)
        )
      )
      .orderBy(asc(deliveryStops.position));
  }
}
