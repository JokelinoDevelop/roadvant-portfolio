import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import { and, desc, eq, gte, isNull, lte, or, sql } from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import { geographyPoint } from "@/core/database/geography";
import {
  deliveries,
  deliveryStops,
  deliveryTrackingPoints,
  deliveryTrackingSessions,
} from "@/core/database/schemas";
import { distanceToArrivalArea } from "@/geofences/arrival-area.sql";
import { GEOFENCE_THRESHOLDS } from "@/geofences/geofence.thresholds";

/** Geofence warnings on stops: an arrival tapped far away, an out-of-order visit. */
@Injectable()
export class StopWarningsRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  /**
   * How far the delivery's latest point captured since `since` is from the
   * stop's arrival area, with the stop's radius; null without such a point
   * or a placed stop. Reads one point by the session/capture index.
   */
  async findLatestDistance(deliveryId: string, stopId: string, since: Date) {
    const [latest] = await this.txHost.tx
      .select({
        latitude: deliveryTrackingPoints.latitude,
        longitude: deliveryTrackingPoints.longitude,
      })
      .from(deliveryTrackingPoints)
      .innerJoin(
        deliveryTrackingSessions,
        eq(deliveryTrackingSessions.id, deliveryTrackingPoints.sessionId)
      )
      .where(
        and(
          eq(deliveryTrackingSessions.deliveryId, deliveryId),
          gte(deliveryTrackingPoints.capturedAt, since),
          or(
            isNull(deliveryTrackingPoints.accuracy),
            lte(
              deliveryTrackingPoints.accuracy,
              GEOFENCE_THRESHOLDS.maxAccuracyMeters
            )
          )
        )
      )
      .orderBy(desc(deliveryTrackingPoints.capturedAt))
      .limit(1);

    if (!latest) {
      return null;
    }

    const point = geographyPoint(latest.latitude, latest.longitude);

    const [measured] = await this.txHost.tx
      .select({
        distanceMeters: distanceToArrivalArea(deliveryStops, point),
        radiusMeters: deliveryStops.arrivalRadiusMeters,
      })
      .from(deliveryStops)
      .where(
        and(
          eq(deliveryStops.id, stopId),
          eq(deliveryStops.deliveryId, deliveryId),
          sql`${deliveryStops.geoPosition} IS NOT NULL`
        )
      );

    return measured
      ? {
          distanceMeters: Number(measured.distanceMeters),
          radiusMeters: measured.radiusMeters,
        }
      : null;
  }

  async flagArrivalFar(stopId: string, at: Date) {
    await this.txHost.tx
      .update(deliveryStops)
      .set({ arrivalFarFromStopAt: at })
      .where(eq(deliveryStops.id, stopId));
  }

  async clearArrivalFar(stopId: string) {
    await this.txHost.tx
      .update(deliveryStops)
      .set({ arrivalFarFromStopAt: null })
      .where(eq(deliveryStops.id, stopId));
  }

  /** Flags the stop once; a stop already flagged keeps its first time. */
  async flagVisitedOutOfOrder(stopId: string, at: Date) {
    await this.txHost.tx
      .update(deliveryStops)
      .set({ visitedOutOfOrderAt: at })
      .where(
        and(
          eq(deliveryStops.id, stopId),
          isNull(deliveryStops.visitedOutOfOrderAt)
        )
      );
  }

  /** Clears both warnings on a stop of the organization's delivery. */
  async dismiss(organizationId: string, deliveryId: string, stopId: string) {
    const dismissed = await this.txHost.tx
      .update(deliveryStops)
      .set({ arrivalFarFromStopAt: null, visitedOutOfOrderAt: null })
      .where(
        and(
          eq(deliveryStops.id, stopId),
          eq(deliveryStops.deliveryId, deliveryId),
          sql`EXISTS (SELECT 1 FROM ${deliveries} d WHERE d.id = ${deliveryStops.deliveryId} AND d.organization_id = ${organizationId})`
        )
      )
      .returning({ id: deliveryStops.id });

    return dismissed.length > 0;
  }
}
