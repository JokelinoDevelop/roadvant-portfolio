import { Injectable } from "@nestjs/common";

import type { DeliveryTrackingSession } from "@/core/database/schemas";

import { ActivityWriterRepository } from "../activity/activity-writer.repository";
import { TrackingSessionsRepository } from "./tracking-sessions.repository";

@Injectable()
export class TrackingClosureService {
  constructor(
    private readonly sessions: TrackingSessionsRepository,
    private readonly activity: ActivityWriterRepository
  ) {}

  // Caller holds the tracking transaction and all affected driver/delivery locks.
  async closeDelivery(
    deliveryId: string,
    reason: DeliveryTrackingSession["endReason"],
    actorId: string,
    now = new Date()
  ) {
    const closed = await this.sessions.closeOpenForDelivery(
      deliveryId,
      reason,
      now
    );

    await Promise.all(
      closed.map((session) => this.recordEnd(session, actorId, now))
    );
  }

  async recordEnd(
    session: DeliveryTrackingSession,
    actorId: string,
    occurredAt: Date
  ) {
    await this.activity.append({
      id: `tracking:${session.id}:ended`,
      deliveryId: session.deliveryId,
      actorId,
      occurredAt,
      details: {
        kind: "tracking",
        requestId: session.requestId,
        sessionId: session.id,
        action: "ended",
        reason: session.endReason,
      },
    });
  }
}
