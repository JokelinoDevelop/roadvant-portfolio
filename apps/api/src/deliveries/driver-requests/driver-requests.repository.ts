import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import { and, desc, eq, inArray, isNull, or, sql } from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import {
  deliveries,
  driverRequests,
  rosterDrivers,
  users,
} from "@/core/database/schemas";
import type { DriverRequestInsert } from "@/core/database/schemas";

import { DeliveryStatus, DriverRequestState } from "../delivery.enums";
import { DriverRequestInsertReturnedNoRowError } from "./driver-requests.exceptions";

@Injectable()
export class DriverRequestsRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  async findActive(deliveryId: string) {
    const [request] = await this.txHost.tx
      .select()
      .from(driverRequests)
      .where(
        and(
          eq(driverRequests.deliveryId, deliveryId),
          inArray(driverRequests.state, [
            DriverRequestState.Pending,
            DriverRequestState.Accepted,
          ])
        )
      )
      .orderBy(desc(driverRequests.createdAt))
      .limit(1);

    return request ?? null;
  }

  async findActiveById(deliveryId: string, requestId: string) {
    const [request] = await this.txHost.tx
      .select()
      .from(driverRequests)
      .where(
        and(
          eq(driverRequests.deliveryId, deliveryId),
          eq(driverRequests.id, requestId),
          inArray(driverRequests.state, [
            DriverRequestState.Pending,
            DriverRequestState.Accepted,
          ])
        )
      )
      .limit(1);

    return request ?? null;
  }

  /** `carrier` is the load's carrier and its detention terms at send time. */
  async create(
    deliveryId: string,
    senderId: string,
    email: string,
    expiresAt: Date | null,
    carrier: Pick<
      DriverRequestInsert,
      "carrierId" | "carrierDetentionFreeMinutes" | "carrierDetentionRateCents"
    > = {}
  ) {
    const [request] = await this.txHost.tx
      .insert(driverRequests)
      .values({
        deliveryId,
        senderId,
        email,
        expiresAt,
        ...carrier,
        state: DriverRequestState.Pending,
      })
      .returning();

    if (!request) {
      throw new DriverRequestInsertReturnedNoRowError();
    }

    return request;
  }

  /**
   * An own driver put on the load by a dispatcher: accepted from the start,
   * with nobody recorded as accepting. `matchedUserId` is the driver's
   * account when they have one; otherwise they claim it when they next
   * open their loads (`DriverReadsRepository.claimAssignments`).
   */
  async createAssigned(
    deliveryId: string,
    senderId: string,
    email: string,
    matchedUserId: string | null,
    now: Date
  ) {
    const [request] = await this.txHost.tx
      .insert(driverRequests)
      .values({
        deliveryId,
        senderId,
        email,
        matchedUserId,
        state: DriverRequestState.Accepted,
        sentAt: now,
        acceptedAt: now,
        transitionedBy: senderId,
      })
      .returning();

    if (!request) {
      throw new DriverRequestInsertReturnedNoRowError();
    }

    return request;
  }

  /**
   * The verified account a roster driver or a typed email signs in with, if
   * there is one. Never an account being deleted.
   */
  async findDriverAccount(
    organizationId: string,
    recipient: { email: string } | { rosterDriverId: string }
  ) {
    const address =
      "email" in recipient
        ? sql`${recipient.email.toLowerCase()}`
        : sql`(
            select ${rosterDrivers.email} from ${rosterDrivers}
            where ${rosterDrivers.organizationId} = ${organizationId}
              and ${rosterDrivers.id} = ${recipient.rosterDriverId}
          )`;

    const [account] = await this.txHost.tx
      .select({ userId: users.id, email: sql<string>`lower(${users.email})` })
      .from(users)
      .where(
        and(
          eq(sql`lower(${users.email})`, address),
          eq(users.emailVerified, true),
          isNull(users.deletionRequestedAt)
        )
      )
      .limit(1);

    return account ?? null;
  }

  async cancel(requestId: string, actorId: string, now: Date) {
    await this.txHost.tx
      .update(driverRequests)
      .set({
        state: "cancelled",
        cancelledAt: now,
        cancelledBy: actorId,
        transitionedBy: actorId,
      })
      .where(eq(driverRequests.id, requestId));
  }

  async revoke(requestId: string, actorId: string, now: Date) {
    await this.txHost.tx
      .update(driverRequests)
      .set({
        state: DriverRequestState.Revoked,
        revokedAt: now,
        revokedBy: actorId,
        transitionedBy: actorId,
      })
      .where(eq(driverRequests.id, requestId));

    return now;
  }

  async updateDeliveryStatus(
    deliveryId: string,
    status: typeof DeliveryStatus.AwaitingDriver | typeof DeliveryStatus.Active
  ) {
    const [delivery] = await this.txHost.tx
      .update(deliveries)
      .set({ status })
      .where(eq(deliveries.id, deliveryId))
      .returning({ id: deliveries.id });

    return Boolean(delivery);
  }

  async findById(requestId: string) {
    const [row] = await this.txHost.tx
      .select({ request: driverRequests, delivery: deliveries })
      .from(driverRequests)
      .innerJoin(deliveries, eq(driverRequests.deliveryId, deliveries.id))
      .where(eq(driverRequests.id, requestId))
      .limit(1);

    return row ?? null;
  }

  async findForDecision(
    requestId: string,
    userId: string,
    verifiedEmail: string | null
  ) {
    const visible = or(
      and(
        eq(driverRequests.state, DriverRequestState.Accepted),
        eq(driverRequests.matchedUserId, userId)
      ),
      verifiedEmail
        ? and(
            inArray(driverRequests.state, [
              DriverRequestState.Pending,
              DriverRequestState.Revoked,
              DriverRequestState.Declined,
            ]),
            sql`lower(${driverRequests.email}) = ${verifiedEmail.toLowerCase()}`
          )
        : undefined
    );

    const [row] = await this.txHost.tx
      .select({ request: driverRequests, delivery: deliveries })
      .from(driverRequests)
      .innerJoin(deliveries, eq(driverRequests.deliveryId, deliveries.id))
      .where(and(eq(driverRequests.id, requestId), visible))
      .limit(1);

    return row ?? null;
  }

  async updateDriverDecision(
    requestId: string,
    userId: string,
    decision:
      | typeof DriverRequestState.Accepted
      | typeof DriverRequestState.Declined,
    now: Date
  ) {
    await this.txHost.tx
      .update(driverRequests)
      .set({
        state: decision,
        matchedUserId: decision === DriverRequestState.Accepted ? userId : null,
        acceptedAt: decision === DriverRequestState.Accepted ? now : null,
        acceptedBy: decision === DriverRequestState.Accepted ? userId : null,
        declinedAt: decision === DriverRequestState.Declined ? now : null,
        declinedBy: decision === DriverRequestState.Declined ? userId : null,
        transitionedBy: userId,
      })
      .where(eq(driverRequests.id, requestId));

    return now;
  }

  async updateDeliveryForDriver(
    deliveryId: string,
    status: typeof DeliveryStatus.Active | typeof DeliveryStatus.AwaitingDriver
  ) {
    const [delivery] = await this.txHost.tx
      .update(deliveries)
      .set({ status })
      .where(eq(deliveries.id, deliveryId))
      .returning({ id: deliveries.id });

    return Boolean(delivery);
  }
}
