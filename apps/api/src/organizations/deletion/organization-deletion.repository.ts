import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import { and, eq, gt, inArray, isNotNull, isNull, lte } from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import {
  deliveries,
  deliveryStops,
  deliveryTrackingSessions,
  driverCancellationEmails,
  driverRequests,
  members,
  organizations,
  sessions,
  stopMilestoneHistory,
  users,
} from "@/core/database/schemas";
import { withStatementTimeout } from "@/core/database/statement-timeout";

/**
 * Erasure statements cascade through every table an organization owns, and
 * tracking points are the largest; they may run far past the pool's default.
 */
const ERASURE_STATEMENT_TIMEOUT_MS = 10 * 60_000;

/**
 * Scheduled organization deletion: the schedule on the organization row and
 * the erasure of everything under it. Erasure deletes the organization row
 * and lets the foreign keys cascade to every table that belongs to it.
 */
@Injectable()
export class OrganizationDeletionRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  async findOrganization(organizationId: string) {
    const [organization] = await this.txHost.tx
      .select({
        id: organizations.id,
        name: organizations.name,
        deletionRequestedAt: organizations.deletionRequestedAt,
        deletionScheduledFor: organizations.deletionScheduledFor,
      })
      .from(organizations)
      .where(eq(organizations.id, organizationId));

    return organization;
  }

  /** Locks the organization row; writes waiting on the lock see the result. */
  async lockOrganization(organizationId: string) {
    const [organization] = await this.txHost.tx
      .select({
        id: organizations.id,
        deletionRequestedAt: organizations.deletionRequestedAt,
      })
      .from(organizations)
      .where(eq(organizations.id, organizationId))
      .for("update");

    return organization;
  }

  async schedule(
    organizationId: string,
    requestedAt: Date,
    scheduledFor: Date
  ) {
    await this.txHost.tx
      .update(organizations)
      .set({
        deletionRequestedAt: requestedAt,
        deletionScheduledFor: scheduledFor,
      })
      .where(eq(organizations.id, organizationId));
  }

  /** Clears a schedule whose date has not come; false if there was none. */
  async cancel(organizationId: string, now: Date) {
    const cancelled = await this.txHost.tx
      .update(organizations)
      .set({
        deletionRequestedAt: null,
        deletionScheduledFor: null,
        deletionReminderSentAt: null,
      })
      .where(
        and(
          eq(organizations.id, organizationId),
          isNotNull(organizations.deletionRequestedAt),
          gt(organizations.deletionScheduledFor, now)
        )
      )
      .returning({ id: organizations.id });

    return cancelled.length > 0;
  }

  /** Pending driver requests of the organization's open deliveries. */
  findPendingRequests(organizationId: string) {
    return this.txHost.tx
      .select({ requestId: driverRequests.id, deliveryId: deliveries.id })
      .from(driverRequests)
      .innerJoin(deliveries, eq(deliveries.id, driverRequests.deliveryId))
      .where(
        and(
          eq(deliveries.organizationId, organizationId),
          eq(driverRequests.state, "pending")
        )
      );
  }

  /** Members to tell, with real addresses (never deleted accounts). */
  findMemberContacts(organizationId: string) {
    return this.txHost.tx
      .select({ email: users.email, role: members.role })
      .from(members)
      .innerJoin(users, eq(users.id, members.userId))
      .where(
        and(
          eq(members.organizationId, organizationId),
          isNull(users.deletionRequestedAt)
        )
      );
  }

  /** Organizations whose grace period has ended. */
  async findDueIds(now: Date) {
    const rows = await this.txHost.tx
      .select({ id: organizations.id })
      .from(organizations)
      .where(
        and(
          isNotNull(organizations.deletionRequestedAt),
          lte(organizations.deletionScheduledFor, now)
        )
      );

    return rows.map((row) => row.id);
  }

  /**
   * Marks the reminder sent for deletions due by `until` that have not been
   * reminded, and returns them; a missed or late sweep still reminds once.
   */
  claimReminders(now: Date, until: Date) {
    return this.txHost.tx
      .update(organizations)
      .set({ deletionReminderSentAt: now })
      .where(
        and(
          isNotNull(organizations.deletionRequestedAt),
          isNull(organizations.deletionReminderSentAt),
          gt(organizations.deletionScheduledFor, now),
          lte(organizations.deletionScheduledFor, until)
        )
      )
      .returning({
        id: organizations.id,
        name: organizations.name,
        deletionScheduledFor: organizations.deletionScheduledFor,
      });
  }

  /** True when the organization is due for erasure, under its row lock. */
  async lockIfDue(organizationId: string, now: Date) {
    const [due] = await this.txHost.tx
      .select({ id: organizations.id })
      .from(organizations)
      .where(
        and(
          eq(organizations.id, organizationId),
          isNotNull(organizations.deletionRequestedAt),
          lte(organizations.deletionScheduledFor, now)
        )
      )
      .for("update");

    return due !== undefined;
  }

  /** Lifts the statement timeout for the rest of the open erasure transaction. */
  async allowLongErasureStatements() {
    await withStatementTimeout(this.txHost, ERASURE_STATEMENT_TIMEOUT_MS);
  }

  /**
   * Deletes up to `limit` tracking sessions (and with them their points, the
   * largest table) of the organization; returns how many went.
   */
  async deleteTrackingSessionsBatch(organizationId: string, limit: number) {
    const batch = this.txHost.tx
      .select({ id: deliveryTrackingSessions.id })
      .from(deliveryTrackingSessions)
      .where(eq(deliveryTrackingSessions.organizationId, organizationId))
      .limit(limit);

    const deleted = await this.txHost.tx
      .delete(deliveryTrackingSessions)
      .where(inArray(deliveryTrackingSessions.id, batch))
      .returning({ id: deliveryTrackingSessions.id });

    return deleted.length;
  }

  /**
   * Deletes the rows whose foreign keys would refuse the cascade: stop
   * milestone history (`restrict`, so a stop with history is never deleted
   * on its own) and cancellation email records (`no action` on the request).
   */
  async deleteRowsBlockingCascade(organizationId: string) {
    const organizationStops = this.txHost.tx
      .select({ id: deliveryStops.id })
      .from(deliveryStops)
      .innerJoin(deliveries, eq(deliveries.id, deliveryStops.deliveryId))
      .where(eq(deliveries.organizationId, organizationId));

    const organizationRequests = this.txHost.tx
      .select({ id: driverRequests.id })
      .from(driverRequests)
      .innerJoin(deliveries, eq(deliveries.id, driverRequests.deliveryId))
      .where(eq(deliveries.organizationId, organizationId));

    await this.txHost.tx
      .delete(stopMilestoneHistory)
      .where(inArray(stopMilestoneHistory.stopId, organizationStops));

    await this.txHost.tx
      .delete(driverCancellationEmails)
      .where(inArray(driverCancellationEmails.requestId, organizationRequests));
  }

  /**
   * Deletes the organization row; foreign keys cascade to its members,
   * invitations, customers, carriers, deliveries and everything under them.
   * Sessions pointing at it as their active organization are cleared, so
   * former members land where people without an organization do.
   */
  async deleteOrganization(organizationId: string) {
    await this.txHost.tx
      .update(sessions)
      .set({ activeOrganizationId: null })
      .where(eq(sessions.activeOrganizationId, organizationId));

    const deleted = await this.txHost.tx
      .delete(organizations)
      .where(eq(organizations.id, organizationId))
      .returning({ id: organizations.id });

    return deleted.length > 0;
  }
}
