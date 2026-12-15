import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import { and, asc, eq, isNull } from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import {
  deliveries,
  deliveryTrackingSessions,
  driverRequests,
  users,
} from "@/core/database/schemas";

@Injectable()
export class DeliveryLocksRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  async findAffectedDriverIds(deliveryId: string) {
    const assignments = await this.txHost.tx
      .select({ driverId: driverRequests.matchedUserId })
      .from(driverRequests)
      .where(
        and(
          eq(driverRequests.deliveryId, deliveryId),
          eq(driverRequests.state, "accepted")
        )
      );

    const sessions = await this.txHost.tx
      .select({ driverId: deliveryTrackingSessions.driverId })
      .from(deliveryTrackingSessions)
      .where(
        and(
          eq(deliveryTrackingSessions.deliveryId, deliveryId),
          isNull(deliveryTrackingSessions.endedAt)
        )
      );

    return [...assignments, ...sessions].flatMap(({ driverId }) =>
      driverId ? [driverId] : []
    );
  }

  /**
   * Locks each driver's user row, in order. `FOR NO KEY UPDATE` excludes
   * every other driver lock but not foreign-key checks, so a transaction
   * that already holds a delivery can still write rows referencing the
   * driver (a notification, an activity actor) without deadlocking against
   * one that holds the driver and waits for that delivery. Account deletion
   * takes the same lock, so the two never interleave. Returns each driver's
   * deletion state as seen under the lock.
   */
  async lockDrivers(driverIds: string[]) {
    const locked: { id: string; deletionRequestedAt: Date | null }[] = [];

    // Separate statements guarantee acquisition order, independent of query plans.
    for (const id of driverIds) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- Acquire each driver lock in the declared order.
      const [driver] = await this.txHost.tx
        .select({
          id: users.id,
          deletionRequestedAt: users.deletionRequestedAt,
        })
        .from(users)
        .where(eq(users.id, id))
        .for("no key update");

      if (driver) {
        locked.push(driver);
      }
    }

    return locked;
  }

  async lockDelivery(deliveryId: string) {
    const [delivery] = await this.txHost.tx
      .select()
      .from(deliveries)
      .where(eq(deliveries.id, deliveryId))
      .for("update");

    return delivery;
  }

  async lockAssignmentsAndSessions(deliveryId: string) {
    await this.txHost.tx
      .select({ id: driverRequests.id })
      .from(driverRequests)
      .where(eq(driverRequests.deliveryId, deliveryId))
      .orderBy(asc(driverRequests.id))
      .for("update");

    await this.txHost.tx
      .select({ id: deliveryTrackingSessions.id })
      .from(deliveryTrackingSessions)
      .where(eq(deliveryTrackingSessions.deliveryId, deliveryId))
      .orderBy(asc(deliveryTrackingSessions.id))
      .for("update");
  }
}
