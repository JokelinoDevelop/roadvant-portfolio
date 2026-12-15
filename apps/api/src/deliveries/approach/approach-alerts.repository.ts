import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import { and, asc, eq, inArray, isNotNull, isNull, lt, sql } from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import {
  deliveries,
  deliveryStops,
  deliveryTrackingLinks,
  organizations,
  trackingLinkApproachEmails,
} from "@/core/database/schemas";

/** Attempts per approach email, crashes included. */
export const APPROACH_EMAIL_ATTEMPTS = 3;

/** Reads and writes of approach alerts and the shipper approach emails they queue. */
@Injectable()
export class ApproachAlertsRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  /** The delivery, organization and stop an approach alert is about. */
  async findApproachContext(deliveryId: string, stopId: string) {
    const [row] = await this.txHost.tx
      .select({
        organizationId: deliveries.organizationId,
        loadNumber: deliveries.loadNumber,
        deliveryStatus: deliveries.status,
        approachEmailsEnabled: organizations.approachEmailsEnabled,
        stop: {
          id: deliveryStops.id,
          locationName: deliveryStops.locationName,
          position: deliveryStops.position,
          arrivedAt: deliveryStops.arrivedAt,
        },
      })
      .from(deliveries)
      .innerJoin(organizations, eq(organizations.id, deliveries.organizationId))
      .innerJoin(
        deliveryStops,
        and(
          eq(deliveryStops.deliveryId, deliveries.id),
          eq(deliveryStops.id, stopId),
          isNull(deliveryStops.archivedAt)
        )
      )
      .where(eq(deliveries.id, deliveryId));

    return row ?? null;
  }

  /**
   * Queues one approach email per live, emailed tracking link of the
   * delivery for the stop; a pair queued before is left alone.
   */
  async queueEmails(deliveryId: string, stopId: string) {
    await this.txHost.tx.execute(sql`
      INSERT INTO ${trackingLinkApproachEmails} (link_id, stop_id)
      SELECT ${deliveryTrackingLinks.id}, ${stopId}
      FROM ${deliveryTrackingLinks}
      WHERE ${deliveryTrackingLinks.deliveryId} = ${deliveryId}
        AND ${deliveryTrackingLinks.revokedAt} IS NULL
        AND ${deliveryTrackingLinks.recipientEmail} IS NOT NULL
      ON CONFLICT DO NOTHING
    `);
  }

  findPendingEmailIds(limit: number) {
    return this.txHost.tx
      .select({ id: trackingLinkApproachEmails.id })
      .from(trackingLinkApproachEmails)
      .where(
        and(
          eq(trackingLinkApproachEmails.status, "pending"),
          lt(trackingLinkApproachEmails.attempts, APPROACH_EMAIL_ATTEMPTS)
        )
      )
      .orderBy(asc(trackingLinkApproachEmails.createdAt))
      .limit(limit);
  }

  /**
   * Counts an attempt and returns what the email says, or null when it is no
   * longer owed (sent, out of attempts, link revoked, delivery closed).
   */
  async claimEmail(id: string) {
    const [claimed] = await this.txHost.tx
      .update(trackingLinkApproachEmails)
      .set({ attempts: sql`${trackingLinkApproachEmails.attempts} + 1` })
      .where(
        and(
          eq(trackingLinkApproachEmails.id, id),
          eq(trackingLinkApproachEmails.status, "pending"),
          lt(trackingLinkApproachEmails.attempts, APPROACH_EMAIL_ATTEMPTS)
        )
      )
      .returning({
        attempts: trackingLinkApproachEmails.attempts,
        linkId: trackingLinkApproachEmails.linkId,
        stopId: trackingLinkApproachEmails.stopId,
      });

    if (!claimed) {
      return null;
    }

    const [content] = await this.txHost.tx
      .select({
        to: deliveryTrackingLinks.recipientEmail,
        organizationName: organizations.name,
        reference: deliveries.customerReference,
        city: deliveryStops.city,
        region: deliveryStops.region,
      })
      .from(deliveryTrackingLinks)
      .innerJoin(
        deliveries,
        eq(deliveries.id, deliveryTrackingLinks.deliveryId)
      )
      .innerJoin(organizations, eq(organizations.id, deliveries.organizationId))
      .innerJoin(deliveryStops, eq(deliveryStops.id, claimed.stopId))
      .where(
        and(
          eq(deliveryTrackingLinks.id, claimed.linkId),
          isNull(deliveryTrackingLinks.revokedAt),
          isNotNull(deliveryTrackingLinks.recipientEmail),
          inArray(deliveries.status, ["awaiting_driver", "active"])
        )
      );

    return content?.to
      ? { ...content, to: content.to, attempts: claimed.attempts }
      : null;
  }

  /** Records the outcome only while the email is still pending, so a late duplicate job cannot overwrite it. */
  async finishEmail(id: string, status: "sent" | "failed") {
    await this.txHost.tx
      .update(trackingLinkApproachEmails)
      .set({ status, completedAt: new Date() })
      .where(
        and(
          eq(trackingLinkApproachEmails.id, id),
          eq(trackingLinkApproachEmails.status, "pending")
        )
      );
  }
}
