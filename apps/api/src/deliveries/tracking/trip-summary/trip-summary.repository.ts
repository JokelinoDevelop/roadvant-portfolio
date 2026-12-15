import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import { and, asc, eq, isNull, sql } from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import {
  deliveryRouteSummaries,
  deliveryStops,
  deliveryTrackingPoints,
  deliveryTrackingSessions,
} from "@/core/database/schemas";

import { effectiveCutoff } from "../tracking-history.repository";

type DeliveryScope = { organizationId: string; deliveryId: string };

/** Reads the recorded samples and stop milestones a trip summary is built from. */
@Injectable()
export class TripSummaryRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  /**
   * Every sample the broker history shows (up to each session's effective
   * cutoff), in capture order. Bounded by one delivery's history.
   */
  listSamples({ organizationId, deliveryId }: DeliveryScope) {
    return this.txHost.tx
      .select({
        sessionId: deliveryTrackingPoints.sessionId,
        capturedAt: deliveryTrackingPoints.capturedAt,
        latitude: deliveryTrackingPoints.latitude,
        longitude: deliveryTrackingPoints.longitude,
        accuracy: deliveryTrackingPoints.accuracy,
      })
      .from(deliveryTrackingPoints)
      .innerJoin(
        deliveryTrackingSessions,
        eq(deliveryTrackingSessions.id, deliveryTrackingPoints.sessionId)
      )
      .where(
        and(
          eq(deliveryTrackingSessions.organizationId, organizationId),
          eq(deliveryTrackingSessions.deliveryId, deliveryId),
          sql`${deliveryTrackingPoints.capturedAt} <= ${effectiveCutoff}`
        )
      )
      .orderBy(
        asc(deliveryTrackingPoints.capturedAt),
        asc(deliveryTrackingPoints.id)
      );
  }

  /** Trip figures saved when the delivery's recorded route was purged. */
  async findRouteSummary({ organizationId, deliveryId }: DeliveryScope) {
    const [summary] = await this.txHost.tx
      .select({
        trackedFrom: deliveryRouteSummaries.trackedFrom,
        trackedUntil: deliveryRouteSummaries.trackedUntil,
        distanceMeters: deliveryRouteSummaries.distanceMeters,
        drivingMinutes: deliveryRouteSummaries.drivingMinutes,
        stoppedMinutes: deliveryRouteSummaries.stoppedMinutes,
        untrackedMinutes: deliveryRouteSummaries.untrackedMinutes,
        stopPeriodCount: deliveryRouteSummaries.stopPeriodCount,
        sampleCount: deliveryRouteSummaries.sampleCount,
        discardedSampleCount: deliveryRouteSummaries.discardedSampleCount,
        routeHistoryRemovedAt: deliveryRouteSummaries.routeHistoryRemovedAt,
      })
      .from(deliveryRouteSummaries)
      .where(
        and(
          eq(deliveryRouteSummaries.organizationId, organizationId),
          eq(deliveryRouteSummaries.deliveryId, deliveryId)
        )
      );

    return summary;
  }

  /** Current (non-archived) stops in plan order. */
  listStopVisits(deliveryId: string) {
    return this.txHost.tx
      .select({
        stopId: deliveryStops.id,
        appointmentStart: deliveryStops.appointmentStart,
        appointmentEnd: deliveryStops.appointmentEnd,
        arrivedAt: deliveryStops.arrivedAt,
        departedAt: deliveryStops.departedAt,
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
