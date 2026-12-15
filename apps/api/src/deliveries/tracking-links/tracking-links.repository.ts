import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import { and, asc, eq, isNull, lt, or, sql } from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import {
  deliveries,
  deliveryTrackingLinks,
  organizations,
} from "@/core/database/schemas";
import type { DeliveryTrackingLinkInsert } from "@/core/database/schemas";

/** A visit is counted at most once per window, which also keeps writes rare. */
export const VIEW_RECORDING_WINDOW_MS = 5 * 60 * 1000;

const summaryColumns = {
  id: deliveryTrackingLinks.id,
  label: deliveryTrackingLinks.label,
  createdAt: deliveryTrackingLinks.createdAt,
  lastViewedAt: deliveryTrackingLinks.lastViewedAt,
  viewCount: deliveryTrackingLinks.viewCount,
};

@Injectable()
export class TrackingLinksRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  /** The delivery a broker wants to share, scoped to their organization. */
  async findDeliveryToShare(organizationId: string, deliveryId: string) {
    const [row] = await this.txHost.tx
      .select({
        id: deliveries.id,
        customerReference: deliveries.customerReference,
        completedAt: deliveries.completedAt,
        cancelledAt: deliveries.cancelledAt,
        organizationName: organizations.name,
      })
      .from(deliveries)
      .innerJoin(organizations, eq(organizations.id, deliveries.organizationId))
      .where(
        and(
          eq(deliveries.organizationId, organizationId),
          eq(deliveries.id, deliveryId)
        )
      )
      .limit(1);

    return row ?? null;
  }

  async insert(link: DeliveryTrackingLinkInsert) {
    const [created] = await this.txHost.tx
      .insert(deliveryTrackingLinks)
      .values(link)
      .returning(summaryColumns);

    if (!created) {
      throw new Error("Tracking link insert returned no row");
    }

    return created;
  }

  /**
   * Links that have not been revoked, oldest first, each with its stored
   * hash so the service can tell which URLs it can work out again.
   */
  listUnrevoked(organizationId: string, deliveryId: string) {
    return this.txHost.tx
      .select({ ...summaryColumns, tokenHash: deliveryTrackingLinks.tokenHash })
      .from(deliveryTrackingLinks)
      .where(
        and(
          eq(deliveryTrackingLinks.organizationId, organizationId),
          eq(deliveryTrackingLinks.deliveryId, deliveryId),
          isNull(deliveryTrackingLinks.revokedAt)
        )
      )
      .orderBy(
        asc(deliveryTrackingLinks.createdAt),
        asc(deliveryTrackingLinks.id)
      );
  }

  /**
   * Revokes a link in one statement. Returns its label when this call revoked
   * it, `"already-revoked"` when it was revoked before, or null when no such
   * link exists for this delivery and organization.
   */
  async revoke(organizationId: string, deliveryId: string, linkId: string) {
    const scope = and(
      eq(deliveryTrackingLinks.organizationId, organizationId),
      eq(deliveryTrackingLinks.deliveryId, deliveryId),
      eq(deliveryTrackingLinks.id, linkId)
    );

    const [revoked] = await this.txHost.tx
      .update(deliveryTrackingLinks)
      .set({ revokedAt: new Date() })
      .where(and(scope, isNull(deliveryTrackingLinks.revokedAt)))
      .returning({ label: deliveryTrackingLinks.label });

    if (revoked) {
      return revoked;
    }

    const [existing] = await this.txHost.tx
      .select({ id: deliveryTrackingLinks.id })
      .from(deliveryTrackingLinks)
      .where(scope)
      .limit(1);

    return existing ? ("already-revoked" as const) : null;
  }

  /** The unrevoked link for a token hash, with the delivery state expiry needs. */
  async findActiveByTokenHash(tokenHash: string) {
    const [row] = await this.txHost.tx
      .select({
        linkId: deliveryTrackingLinks.id,
        deliveryId: deliveries.id,
        completedAt: deliveries.completedAt,
        cancelledAt: deliveries.cancelledAt,
      })
      .from(deliveryTrackingLinks)
      .innerJoin(
        deliveries,
        and(
          eq(deliveries.id, deliveryTrackingLinks.deliveryId),
          eq(deliveries.organizationId, deliveryTrackingLinks.organizationId)
        )
      )
      .where(
        and(
          eq(deliveryTrackingLinks.tokenHash, tokenHash),
          isNull(deliveryTrackingLinks.revokedAt)
        )
      )
      .limit(1);

    return row ?? null;
  }

  /**
   * Counts a visit unless one was counted within the recording window. The
   * guard lives in the WHERE clause, so a repeat poll matches no row and takes
   * no row lock; no surrounding transaction is needed.
   */
  async recordView(linkId: string, now: Date) {
    const windowStart = new Date(now.getTime() - VIEW_RECORDING_WINDOW_MS);

    await this.txHost.tx
      .update(deliveryTrackingLinks)
      .set({
        lastViewedAt: now,
        viewCount: sql`${deliveryTrackingLinks.viewCount} + 1`,
      })
      .where(
        and(
          eq(deliveryTrackingLinks.id, linkId),
          or(
            isNull(deliveryTrackingLinks.lastViewedAt),
            lt(deliveryTrackingLinks.lastViewedAt, windowStart)
          )
        )
      );
  }

  /** Remembers where the link was emailed, for the approach email. */
  async recordRecipient(linkId: string, email: string) {
    await this.txHost.tx
      .update(deliveryTrackingLinks)
      .set({ recipientEmail: email })
      .where(eq(deliveryTrackingLinks.id, linkId));
  }
}
