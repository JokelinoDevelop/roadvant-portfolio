import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import { and, asc, eq, gt, inArray, or, sql } from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import {
  deliveries,
  notifications,
  organizations,
} from "@/core/database/schemas";
import {
  noLocationCondition,
  requestExpiredCondition,
  runningLateCondition,
} from "@/deliveries/delivery/delivery-attention.rules";
import { currentRouteOffSince } from "@/deliveries/delivery/delivery-eta.sql";
import {
  latestRequestLateral,
  nextStopLateral,
  trackingSignalLateral,
} from "@/deliveries/delivery/delivery-list.joins";

import { requestDriverName } from "../request-driver-name.sql";

const flag = (condition: ReturnType<typeof requestExpiredCondition>) =>
  sql<boolean>`coalesce(${condition}, false)`.mapWith(Boolean);

/**
 * Open deliveries matching a time-based attention rule, across every
 * organization. Reads the delivery tables through the attention view's own
 * joins and rules, so the detector and the view always agree.
 */
@Injectable()
export class AttentionCandidatesRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  /**
   * One page of candidates by delivery id, after `afterDeliveryId` when given.
   * The open-status filter uses the partial `deliveries_open_id_idx`; each
   * lateral reads one delivery's rows through its own index.
   */
  findPage(afterDeliveryId: string | null, limit: number) {
    const { tx } = this.txHost;
    const nextStop = nextStopLateral(tx);
    const latestRequest = latestRequestLateral(tx);
    const trackingSignal = trackingSignalLateral(tx);
    const runningLate = runningLateCondition(nextStop, trackingSignal);
    const requestExpired = requestExpiredCondition(latestRequest);
    const noLocation = noLocationCondition(trackingSignal);

    return tx
      .select({
        deliveryId: deliveries.id,
        organizationId: deliveries.organizationId,
        loadNumber: deliveries.loadNumber,
        nextStop: {
          id: nextStop.id,
          locationName: nextStop.locationName,
          position: nextStop.position,
        },
        latestRequest: {
          id: latestRequest.id,
          email: latestRequest.email,
          driverName: requestDriverName(latestRequest.email),
        },
        lastSignalAt: trackingSignal.lastSignalAt,
        routeOffSince: currentRouteOffSince(trackingSignal, nextStop),
        stationarySince: trackingSignal.stationarySince,
        stationaryLatitude: trackingSignal.stationaryLatitude,
        stationaryLongitude: trackingSignal.stationaryLongitude,
        stationaryPointAt: trackingSignal.stationaryPointAt,
        runningLate: flag(runningLate),
        requestExpired: flag(requestExpired),
        noLocation: flag(noLocation),
        // The organization emails customers about delays and this stop's
        // customer has not been told yet (`CustomerNoticesService`).
        delayNoticeDue: flag(
          and(
            runningLate,
            organizations.delayEmailsEnabled,
            sql`${organizations.deletionRequestedAt} IS NULL`,
            sql`NOT EXISTS (
              SELECT 1 FROM delivery_customer_notices notice
              WHERE notice.delivery_id = ${deliveries.id}
                AND notice.stop_id = ${nextStop.id}
            )`
          )
        ),
      })
      .from(deliveries)
      .innerJoin(organizations, eq(organizations.id, deliveries.organizationId))
      .leftJoinLateral(nextStop, sql`true`)
      .leftJoinLateral(latestRequest, sql`true`)
      .leftJoinLateral(trackingSignal, sql`true`)
      .where(
        and(
          inArray(deliveries.status, ["awaiting_driver", "active"]),
          afterDeliveryId ? gt(deliveries.id, afterDeliveryId) : undefined,
          or(runningLate, requestExpired, noLocation)
        )
      )
      .orderBy(asc(deliveries.id))
      .limit(limit);
  }

  /**
   * Which of these occurrences were already notified to anyone. A condition
   * that keeps holding is skipped here, so it costs no writes on later scans.
   */
  async findNotifiedDedupeKeys(dedupeKeys: string[]) {
    if (dedupeKeys.length === 0) {
      return new Set<string>();
    }

    const rows = await this.txHost.tx
      .selectDistinct({ dedupeKey: notifications.dedupeKey })
      .from(notifications)
      .where(inArray(notifications.dedupeKey, dedupeKeys));

    return new Set(rows.map((row) => row.dedupeKey));
  }
}

export type AttentionCandidate = Awaited<
  ReturnType<AttentionCandidatesRepository["findPage"]>
>[number];
