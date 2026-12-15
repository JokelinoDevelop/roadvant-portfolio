import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import { and, eq, isNull, sql } from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import { deliveries, driverRequests } from "@/core/database/schemas";
import { driverVisibility } from "@/driver/reads/driver-visibility";

@Injectable()
export class DriverRequestSeenRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  /**
   * Stamps `seenAt` on a request the driver can see, only while it is still
   * unset. Returns null when nothing changed: already seen, or not visible.
   * `updatedAt` is kept, because opening a request is not a change to it.
   */
  async markFirstSeen(
    requestId: string,
    userId: string,
    verifiedEmail: string | null,
    now: Date
  ) {
    const [row] = await this.txHost.tx
      .update(driverRequests)
      .set({ seenAt: now, updatedAt: sql`${driverRequests.updatedAt}` })
      .from(deliveries)
      .where(
        and(
          eq(driverRequests.deliveryId, deliveries.id),
          eq(driverRequests.id, requestId),
          isNull(driverRequests.seenAt),
          driverVisibility(userId, verifiedEmail, now)
        )
      )
      .returning({ seenAt: driverRequests.seenAt });

    return row?.seenAt ?? null;
  }

  /** The stored `seenAt` of a request the driver can see; undefined when not visible. */
  async findSeenAt(
    requestId: string,
    userId: string,
    verifiedEmail: string | null,
    now: Date
  ) {
    const [row] = await this.txHost.tx
      .select({ seenAt: driverRequests.seenAt })
      .from(driverRequests)
      .innerJoin(deliveries, eq(driverRequests.deliveryId, deliveries.id))
      .where(
        and(
          eq(driverRequests.id, requestId),
          driverVisibility(userId, verifiedEmail, now)
        )
      )
      .limit(1);

    return row;
  }
}
