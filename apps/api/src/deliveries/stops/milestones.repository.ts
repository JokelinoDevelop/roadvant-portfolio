import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import { and, desc, eq, sql } from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import {
  deliveries,
  deliveryStops,
  stopMilestoneHistory,
} from "@/core/database/schemas";
import type {
  DeliveryStopInsert,
  StopMilestoneHistory,
} from "@/core/database/schemas";

import { StopMilestoneType } from "../delivery.enums";
import { MilestoneHistoryInsertReturnedNoRowError } from "./stops.exceptions";

export type MilestoneWrite = {
  source: StopMilestoneHistory["source"];
  /** The visit a detected time rests on. */
  visitId?: string;
};

function stopMilestoneColumns(
  milestone: StopMilestoneHistory["milestone"],
  value: Date | null,
  write: MilestoneWrite
): Partial<DeliveryStopInsert> {
  const arrival = milestone === StopMilestoneType.Arrival;
  const source = value === null ? null : write.source;

  const columns: Partial<DeliveryStopInsert> = arrival
    ? { arrivedAt: value, arrivalSource: source }
    : { departedAt: value, departureSource: source };

  // Clearing drops the link; a detected time sets it; a person's time keeps it.
  const visitId = value === null ? null : write.visitId;

  if (visitId !== undefined) {
    columns[arrival ? "arrivalVisitId" : "departureVisitId"] = visitId;
  }

  return columns;
}

@Injectable()
export class MilestonesRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  async findStopForUpdate(deliveryId: string, stopId: string) {
    const [stop] = await this.txHost.tx
      .select()
      .from(deliveryStops)
      .where(
        and(
          eq(deliveryStops.deliveryId, deliveryId),
          eq(deliveryStops.id, stopId),
          sql`${deliveryStops.archivedAt} IS NULL`
        )
      )
      .for("update")
      .limit(1);

    return stop ?? null;
  }

  /**
   * Whether the latest change to the stop's milestone was a person clearing
   * it: detection must leave that empty.
   */
  async wasClearedByPerson(
    stopId: string,
    milestone: StopMilestoneHistory["milestone"]
  ) {
    const [latest] = await this.txHost.tx
      .select({
        newValue: stopMilestoneHistory.newValue,
        source: stopMilestoneHistory.source,
      })
      .from(stopMilestoneHistory)
      .where(
        and(
          eq(stopMilestoneHistory.stopId, stopId),
          eq(stopMilestoneHistory.milestone, milestone)
        )
      )
      .orderBy(
        desc(stopMilestoneHistory.occurredAt),
        desc(stopMilestoneHistory.id)
      )
      .limit(1);

    return (
      latest !== undefined &&
      latest.newValue === null &&
      latest.source !== "detected"
    );
  }

  async hasHistory(
    stopId: string,
    milestone: StopMilestoneHistory["milestone"]
  ) {
    const [row] = await this.txHost.tx
      .select({ id: stopMilestoneHistory.id })
      .from(stopMilestoneHistory)
      .where(
        and(
          eq(stopMilestoneHistory.stopId, stopId),
          eq(stopMilestoneHistory.milestone, milestone)
        )
      )
      .limit(1);

    return Boolean(row);
  }

  /**
   * Writes the stop's time with its source and a history row. A detected time
   * links its visit; clearing a time drops its source and link; a person's
   * time keeps an earlier visit link as evidence.
   */
  async setMilestone(
    stopId: string,
    milestone: StopMilestoneHistory["milestone"],
    oldValue: Date | null,
    newValue: Date | null,
    actorId: string,
    correction: boolean,
    write: MilestoneWrite
  ) {
    await this.txHost.tx
      .update(deliveryStops)
      .set(stopMilestoneColumns(milestone, newValue, write))
      .where(eq(deliveryStops.id, stopId));

    const [history] = await this.txHost.tx
      .insert(stopMilestoneHistory)
      .values({
        stopId,
        milestone,
        oldValue,
        newValue,
        actorId,
        isBrokerCorrection: correction,
        source: write.source,
      })
      .returning({
        id: stopMilestoneHistory.id,
        occurredAt: stopMilestoneHistory.occurredAt,
      });

    if (!history) {
      throw new MilestoneHistoryInsertReturnedNoRowError();
    }

    return history;
  }

  async touchDelivery(deliveryId: string): Promise<void> {
    await this.txHost.tx
      .update(deliveries)
      .set({ updatedAt: new Date() })
      .where(eq(deliveries.id, deliveryId));
  }

  /** A history row confirming a detected time without changing it. */
  async confirmMilestone(
    stopId: string,
    milestone: StopMilestoneHistory["milestone"],
    value: Date,
    actorId: string
  ) {
    await this.txHost.tx.insert(stopMilestoneHistory).values({
      stopId,
      milestone,
      oldValue: value,
      newValue: value,
      actorId,
      source: "driver",
    });
  }
}
