import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import type { SQL } from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import {
  deliveries,
  deliveryStops,
  driverRequests,
  organizations,
} from "@/core/database/schemas";

/** The calendar month an instant falls in, on the owning broker's clock. */
function monthInOrganizationZone(instant: SQL) {
  return sql`date_trunc('month', ${instant} at time zone ${organizations.timeZone})`;
}

@Injectable()
export class DriverStatsRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  /**
   * Deliveries the driver accepted and completed in the calendar month that
   * contains `now`. The month is read in the time zone of the broker
   * organization that owns each delivery, the same clock its broker sees.
   */
  listCompletedThisMonth(driverId: string, now: Date) {
    return this.txHost.tx
      .select({
        id: deliveries.id,
        drivingDistanceMeters: deliveries.drivingDistanceMeters,
        drivingDistanceRouteKey: deliveries.drivingDistanceRouteKey,
      })
      .from(driverRequests)
      .innerJoin(deliveries, eq(driverRequests.deliveryId, deliveries.id))
      .innerJoin(organizations, eq(deliveries.organizationId, organizations.id))
      .where(
        and(
          eq(driverRequests.state, "accepted"),
          eq(driverRequests.matchedUserId, driverId),
          eq(deliveries.status, "completed"),
          sql`${monthInOrganizationZone(sql`${deliveries.completedAt}`)} = ${monthInOrganizationZone(sql`${now.toISOString()}::timestamptz`)}`
        )
      );
  }

  /** Current stops of the given deliveries in plan order, for distance and timing. */
  async listStops(deliveryIds: string[]) {
    if (deliveryIds.length === 0) {
      return [];
    }

    return await this.txHost.tx
      .select({
        deliveryId: deliveryStops.deliveryId,
        latitude: deliveryStops.latitude,
        longitude: deliveryStops.longitude,
        appointmentStart: deliveryStops.appointmentStart,
        appointmentEnd: deliveryStops.appointmentEnd,
        arrivedAt: deliveryStops.arrivedAt,
      })
      .from(deliveryStops)
      .where(
        and(
          inArray(deliveryStops.deliveryId, deliveryIds),
          isNull(deliveryStops.archivedAt)
        )
      )
      .orderBy(deliveryStops.deliveryId, deliveryStops.position);
  }
}
