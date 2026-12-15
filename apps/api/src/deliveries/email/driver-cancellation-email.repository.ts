import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import { and, eq, gt, gte, lt, lte, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import {
  deliveries,
  driverCancellationEmails as emails,
  driverRequests,
  users,
} from "@/core/database/schemas";

import {
  CANCELLATION_EMAIL_BATCH_SIZE,
  CANCELLATION_EMAIL_CLAIM_MS,
  CANCELLATION_EMAIL_MAX_ATTEMPTS,
  CANCELLATION_EMAIL_RETRY_MS,
} from "./driver-cancellation-email.constants";
import type { CancellationEmailOutcome } from "./driver-cancellation-email.constants";

const recipient = alias(users, "cancellation_recipient");
const driver = alias(users, "cancellation_driver");

/** Only due work or an expired lease may be reclaimed; a live worker owns its attempt. */
function recoverableAt(now: Date) {
  return or(
    and(eq(emails.status, "queued"), lte(emails.nextAttemptAt, now)),
    and(eq(emails.status, "sending"), lte(emails.claimExpiresAt, now))
  );
}

@Injectable()
export class DriverCancellationEmailRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  async recordCancellationEmail(
    requestId: string,
    recipientId: string,
    createdAt: Date
  ) {
    await this.txHost.tx
      .insert(emails)
      .values({ requestId, recipientId, createdAt });
  }

  /** Reconciliation never resets the persistent attempt budget, including after Redis loss. */
  findRecoverable() {
    return this.txHost.tx
      .select({
        requestId: emails.requestId,
        attemptCount: emails.attemptCount,
      })
      .from(emails)
      .where(recoverableAt(new Date()))
      .orderBy(emails.nextAttemptAt, emails.requestId)
      .limit(CANCELLATION_EMAIL_BATCH_SIZE);
  }

  /** Atomically acquire a bounded attempt; its number fences all subsequent writes. */
  async claim(requestId: string): Promise<number | null> {
    const now = new Date();

    const [claim] = await this.txHost.tx
      .update(emails)
      .set({
        status: "sending",
        attemptCount: sql`${emails.attemptCount} + 1`,
        lastAttemptAt: now,
        updatedAt: now,
        claimExpiresAt: new Date(now.getTime() + CANCELLATION_EMAIL_CLAIM_MS),
      })
      .where(
        and(
          eq(emails.requestId, requestId),
          recoverableAt(now),
          lt(emails.attemptCount, CANCELLATION_EMAIL_MAX_ATTEMPTS)
        )
      )
      .returning({ attemptCount: emails.attemptCount });

    return claim?.attemptCount ?? null;
  }

  async getContext(requestId: string) {
    const [context] = await this.txHost.tx
      .select({
        email: recipient.email,
        driverName: driver.name,
        driverEmail: driver.email,
        loadNumber: deliveries.loadNumber,
        deliveryId: deliveries.id,
        cancelledAt: emails.createdAt,
      })
      .from(emails)
      .innerJoin(driverRequests, eq(emails.requestId, driverRequests.id))
      .innerJoin(deliveries, eq(driverRequests.deliveryId, deliveries.id))
      .innerJoin(recipient, eq(emails.recipientId, recipient.id))
      .innerJoin(driver, eq(driverRequests.matchedUserId, driver.id))
      .where(
        and(
          eq(emails.requestId, requestId),
          eq(driverRequests.state, "cancelled")
        )
      )
      .limit(1);

    return context ?? null;
  }

  async releaseForRetry(requestId: string, attempt: number) {
    const now = new Date();

    await this.txHost.tx
      .update(emails)
      .set({
        status: "queued",
        claimExpiresAt: null,
        updatedAt: now,
        nextAttemptAt: new Date(
          now.getTime() + CANCELLATION_EMAIL_RETRY_MS * 2 ** (attempt - 1)
        ),
      })
      .where(this.ownedClaim(requestId, attempt, now));
  }

  /** A worker whose lease has expired cannot publish an outcome, even before reclamation. */
  async finish(
    requestId: string,
    attempt: number,
    status: CancellationEmailOutcome,
    summary: string | null
  ) {
    const now = new Date();

    const [result] = await this.txHost.tx
      .update(emails)
      .set({
        status,
        failureSummary: summary,
        claimExpiresAt: null,
        updatedAt: now,
        sentAt: status === "sent" ? now : null,
      })
      .where(this.ownedClaim(requestId, attempt, now))
      .returning();

    return result ?? null;
  }

  /** Fail crashed, exhausted attempts without stealing a live claim. */
  async finishRecoverable(requestId: string, summary: string) {
    const now = new Date();

    const [result] = await this.txHost.tx
      .update(emails)
      .set({
        status: "failed",
        failureSummary: summary,
        claimExpiresAt: null,
        updatedAt: now,
      })
      .where(
        and(
          eq(emails.requestId, requestId),
          recoverableAt(now),
          gte(emails.attemptCount, CANCELLATION_EMAIL_MAX_ATTEMPTS)
        )
      )
      .returning();

    return result ?? null;
  }

  async findDeliveryId(requestId: string) {
    const [request] = await this.txHost.tx
      .select({ deliveryId: driverRequests.deliveryId })
      .from(driverRequests)
      .where(eq(driverRequests.id, requestId))
      .limit(1);

    return request?.deliveryId ?? null;
  }

  private ownedClaim(requestId: string, attempt: number, now: Date) {
    return and(
      eq(emails.requestId, requestId),
      eq(emails.status, "sending"),
      eq(emails.attemptCount, attempt),
      gt(emails.claimExpiresAt, now)
    );
  }
}
