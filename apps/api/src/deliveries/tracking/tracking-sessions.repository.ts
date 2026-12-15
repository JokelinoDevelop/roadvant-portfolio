import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import { and, eq, isNull, sql } from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import {
  deliveries,
  driverRequests,
  deliveryTrackingSessions,
} from "@/core/database/schemas";
import type { DeliveryTrackingSessionInsert } from "@/core/database/schemas";

import {
  TrackingSessionInsertReturnedNoRowError,
  TrackingSessionUpdateReturnedNoRowError,
} from "./tracking.exceptions";

@Injectable()
export class TrackingSessionsRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  closeOpenForDelivery(
    deliveryId: string,
    endReason: DeliveryTrackingSessionInsert["endReason"],
    now: Date
  ) {
    return this.txHost.tx
      .update(deliveryTrackingSessions)
      .set({ endedAt: now, endReason, stopReceivedAt: now })
      .where(
        and(
          eq(deliveryTrackingSessions.deliveryId, deliveryId),
          isNull(deliveryTrackingSessions.endedAt)
        )
      )
      .returning();
  }

  async findById(id: string) {
    const [session] = await this.txHost.tx
      .select()
      .from(deliveryTrackingSessions)
      .where(eq(deliveryTrackingSessions.id, id))
      .limit(1);

    return session;
  }

  async findAssignment(requestId: string) {
    const [row] = await this.txHost.tx
      .select({ assignment: driverRequests, delivery: deliveries })
      .from(driverRequests)
      .innerJoin(deliveries, eq(driverRequests.deliveryId, deliveries.id))
      .where(eq(driverRequests.id, requestId))
      .limit(1);

    return row;
  }

  async markAssignmentStarted(requestId: string, startedAt: Date) {
    await this.txHost.tx
      .update(driverRequests)
      .set({
        startedAt: sql`coalesce(${driverRequests.startedAt}, ${startedAt})`,
      })
      .where(eq(driverRequests.id, requestId));
  }

  async close(
    id: string,
    input: Pick<
      DeliveryTrackingSessionInsert,
      "endedAt" | "endReason" | "clientStoppedAt" | "stopReceivedAt"
    >
  ) {
    const [session] = await this.txHost.tx
      .update(deliveryTrackingSessions)
      .set(input)
      .where(eq(deliveryTrackingSessions.id, id))
      .returning();

    if (!session) {
      throw new TrackingSessionUpdateReturnedNoRowError();
    }

    return session;
  }

  async insert(input: DeliveryTrackingSessionInsert) {
    const [session] = await this.txHost.tx
      .insert(deliveryTrackingSessions)
      .values(input)
      .returning();

    if (!session) {
      throw new TrackingSessionInsertReturnedNoRowError();
    }

    return session;
  }

  async findOpenForDriver(driverId: string) {
    const [session] = await this.txHost.tx
      .select()
      .from(deliveryTrackingSessions)
      .where(
        and(
          eq(deliveryTrackingSessions.driverId, driverId),
          isNull(deliveryTrackingSessions.endedAt)
        )
      )
      .limit(1);

    return session;
  }

  /**
   * Records that points at or below the geofence cursor arrived, keeping the
   * lowest such sequence, so the next evaluation replays from there.
   */
  async markGeofenceRewind(sessionId: string, sequence: number) {
    await this.txHost.tx
      .update(deliveryTrackingSessions)
      .set({
        geofenceRewindSequence: sql`LEAST(coalesce(${deliveryTrackingSessions.geofenceRewindSequence}, ${sequence}), ${sequence})`,
      })
      .where(eq(deliveryTrackingSessions.id, sessionId));
  }
}
