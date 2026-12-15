import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import { and, eq } from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import { deliveryTrackingCommands } from "@/core/database/schemas";
import type {
  DeliveryTrackingCommand,
  DeliveryTrackingCommandInsert,
} from "@/core/database/schemas";

export type TrackingCommandIdentity = Pick<
  DeliveryTrackingCommandInsert,
  "actorId" | "commandId" | "operation" | "subjectId" | "payload"
>;

@Injectable()
export class TrackingCommandsRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  async claim(identity: TrackingCommandIdentity) {
    const [claimedCommand] = await this.txHost.tx
      .insert(deliveryTrackingCommands)
      .values(identity)
      .onConflictDoNothing({
        target: [
          deliveryTrackingCommands.actorId,
          deliveryTrackingCommands.commandId,
        ],
      })
      .returning();

    return claimedCommand;
  }

  async findByIdentity(actorId: string, commandId: string) {
    const [storedCommand] = await this.txHost.tx
      .select()
      .from(deliveryTrackingCommands)
      .where(
        and(
          eq(deliveryTrackingCommands.actorId, actorId),
          eq(deliveryTrackingCommands.commandId, commandId)
        )
      )
      .limit(1);

    return storedCommand;
  }

  async saveOutcome(
    actorId: string,
    commandId: string,
    commandOutcome: NonNullable<DeliveryTrackingCommand["outcome"]>
  ) {
    await this.txHost.tx
      .update(deliveryTrackingCommands)
      .set({ outcome: commandOutcome, completedAt: new Date() })
      .where(
        and(
          eq(deliveryTrackingCommands.actorId, actorId),
          eq(deliveryTrackingCommands.commandId, commandId)
        )
      );
  }
}
