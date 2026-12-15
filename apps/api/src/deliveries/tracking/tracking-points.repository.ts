import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import { and, eq, inArray } from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import { deliveryTrackingPoints } from "@/core/database/schemas";
import type { DeliveryTrackingPointInsert } from "@/core/database/schemas";

@Injectable()
export class TrackingPointsRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  async insertBatch(points: DeliveryTrackingPointInsert[]) {
    if (points.length === 0) {
      return;
    }

    await this.txHost.tx.insert(deliveryTrackingPoints).values(points);
  }

  findBySequences(sessionId: string, sequences: number[]) {
    if (sequences.length === 0) {
      return Promise.resolve([]);
    }

    return this.txHost.tx
      .select()
      .from(deliveryTrackingPoints)
      .where(
        and(
          eq(deliveryTrackingPoints.sessionId, sessionId),
          inArray(deliveryTrackingPoints.sequence, sequences)
        )
      );
  }
}
