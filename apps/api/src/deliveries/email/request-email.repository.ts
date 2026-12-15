import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import { and, desc, eq, lt, or, sql } from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import {
  deliveries,
  driverRequests,
  organizations,
  requestEmailDispatches,
} from "@/core/database/schemas";

import { RequestEmailDispatchStatus } from "../delivery.enums";
import { EmailDispatchInsertReturnedNoRowError } from "./request-email.exceptions";

@Injectable()
export class RequestEmailDispatchRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  async create(requestId: string) {
    const [dispatch] = await this.txHost.tx
      .insert(requestEmailDispatches)
      .values({ requestId })
      .returning();

    if (!dispatch) {
      throw new EmailDispatchInsertReturnedNoRowError();
    }

    return dispatch;
  }

  async latest(requestId: string) {
    const [dispatch] = await this.txHost.tx
      .select()
      .from(requestEmailDispatches)
      .where(eq(requestEmailDispatches.requestId, requestId))
      .orderBy(desc(requestEmailDispatches.createdAt))
      .limit(1);

    return dispatch ?? null;
  }

  async suppressQueued(requestId: string) {
    const res = await this.txHost.tx
      .update(requestEmailDispatches)
      .set({ status: RequestEmailDispatchStatus.Suppressed })
      .where(
        and(
          eq(requestEmailDispatches.requestId, requestId),
          eq(requestEmailDispatches.status, RequestEmailDispatchStatus.Queued)
        )
      )
      .returning({
        id: requestEmailDispatches.id,
        requestId: requestEmailDispatches.requestId,
        updatedAt: requestEmailDispatches.updatedAt,
        failureSummary: requestEmailDispatches.failureSummary,
      });

    return res;
  }

  async findQueueableIds() {
    const now = new Date();

    const rows = await this.txHost.tx
      .select({ id: requestEmailDispatches.id })
      .from(requestEmailDispatches)
      .where(
        or(
          eq(requestEmailDispatches.status, RequestEmailDispatchStatus.Queued),
          and(
            eq(
              requestEmailDispatches.status,
              RequestEmailDispatchStatus.Sending
            ),
            lt(requestEmailDispatches.claimExpiresAt, now)
          )
        )
      );

    return rows.map((row) => row.id);
  }

  async claim(dispatchId: string, leaseMs: number): Promise<number | null> {
    const now = new Date();

    const claimExpiresAt = new Date(now.getTime() + leaseMs);

    const [dispatch] = await this.txHost.tx
      .update(requestEmailDispatches)
      .set({
        status: RequestEmailDispatchStatus.Sending,
        attemptCount: sql`${requestEmailDispatches.attemptCount} + 1`,
        lastAttemptAt: now,
        claimExpiresAt,
      })
      .where(
        and(
          eq(requestEmailDispatches.id, dispatchId),
          or(
            eq(
              requestEmailDispatches.status,
              RequestEmailDispatchStatus.Queued
            ),
            and(
              eq(
                requestEmailDispatches.status,
                RequestEmailDispatchStatus.Sending
              ),
              lt(requestEmailDispatches.claimExpiresAt, now)
            )
          )
        )
      )
      .returning({ attemptCount: requestEmailDispatches.attemptCount });

    return dispatch?.attemptCount ?? null;
  }

  async getContext(dispatchId: string) {
    const [row] = await this.txHost.tx
      .select({
        requestId: driverRequests.id,
        email: driverRequests.email,
        requestState: driverRequests.state,
        // An accepted request nobody accepted is a direct assignment.
        assigned:
          sql<boolean>`${driverRequests.state} = 'accepted' and ${driverRequests.acceptedBy} is null`.mapWith(
            Boolean
          ),
        deliveryStatus: deliveries.status,
        loadNumber: deliveries.loadNumber,
        organizationName: organizations.name,
      })
      .from(requestEmailDispatches)
      .innerJoin(
        driverRequests,
        eq(requestEmailDispatches.requestId, driverRequests.id)
      )
      .innerJoin(deliveries, eq(driverRequests.deliveryId, deliveries.id))
      .innerJoin(organizations, eq(deliveries.organizationId, organizations.id))
      .where(eq(requestEmailDispatches.id, dispatchId))
      .limit(1);

    return row ?? null;
  }

  async markSent(dispatchId: string, claimAttempt: number) {
    const now = new Date();

    const [dispatch] = await this.txHost.tx
      .update(requestEmailDispatches)
      .set({
        status: RequestEmailDispatchStatus.Sent,
        sentAt: now,
        claimExpiresAt: null,
      })
      .where(
        and(
          eq(requestEmailDispatches.id, dispatchId),
          eq(requestEmailDispatches.status, RequestEmailDispatchStatus.Sending),
          eq(requestEmailDispatches.attemptCount, claimAttempt)
        )
      )
      .returning({
        id: requestEmailDispatches.id,
        requestId: requestEmailDispatches.requestId,
        updatedAt: requestEmailDispatches.updatedAt,
        failureSummary: requestEmailDispatches.failureSummary,
      });

    return dispatch ?? null;
  }

  async markSuppressed(dispatchId: string, claimAttempt: number) {
    const [dispatch] = await this.txHost.tx
      .update(requestEmailDispatches)
      .set({
        status: RequestEmailDispatchStatus.Suppressed,
        claimExpiresAt: null,
      })
      .where(
        and(
          eq(requestEmailDispatches.id, dispatchId),
          eq(requestEmailDispatches.status, RequestEmailDispatchStatus.Sending),
          eq(requestEmailDispatches.attemptCount, claimAttempt)
        )
      )
      .returning({
        id: requestEmailDispatches.id,
        requestId: requestEmailDispatches.requestId,
        updatedAt: requestEmailDispatches.updatedAt,
        failureSummary: requestEmailDispatches.failureSummary,
      });

    return dispatch ?? null;
  }

  async releaseForRetry(dispatchId: string, claimAttempt: number) {
    const [dispatch] = await this.txHost.tx
      .update(requestEmailDispatches)
      .set({
        status: RequestEmailDispatchStatus.Queued,
        claimExpiresAt: null,
      })
      .where(
        and(
          eq(requestEmailDispatches.id, dispatchId),
          eq(requestEmailDispatches.status, RequestEmailDispatchStatus.Sending),
          eq(requestEmailDispatches.attemptCount, claimAttempt)
        )
      )
      .returning({ id: requestEmailDispatches.id });

    return dispatch ?? null;
  }

  async markFailed(
    dispatchId: string,
    failureSummary: string,
    claimAttempt: number
  ) {
    const [dispatch] = await this.txHost.tx
      .update(requestEmailDispatches)
      .set({
        status: RequestEmailDispatchStatus.Failed,
        failureSummary,
        claimExpiresAt: null,
      })
      .where(
        and(
          eq(requestEmailDispatches.id, dispatchId),
          eq(requestEmailDispatches.status, RequestEmailDispatchStatus.Sending),
          eq(requestEmailDispatches.attemptCount, claimAttempt)
        )
      )
      .returning({
        id: requestEmailDispatches.id,
        requestId: requestEmailDispatches.requestId,
        updatedAt: requestEmailDispatches.updatedAt,
        failureSummary: requestEmailDispatches.failureSummary,
      });

    return dispatch ?? null;
  }

  async findDeliveryIdForRequest(requestId: string) {
    const [request] = await this.txHost.tx
      .select({ deliveryId: driverRequests.deliveryId })
      .from(driverRequests)
      .where(eq(driverRequests.id, requestId))
      .limit(1);

    return request?.deliveryId ?? null;
  }
}
