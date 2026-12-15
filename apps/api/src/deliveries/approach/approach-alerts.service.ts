import { Transactional } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";

import { OUTBOX_TOPICS } from "@/core/outbox/outbox-topics";
import { OutboxWriter } from "@/core/outbox/outbox-writer.service";

import { ATTENTION_THRESHOLDS } from "../delivery/delivery-attention.thresholds";
import { ApproachAlertsRepository } from "./approach-alerts.repository";

/**
 * Tells the organization (and, when it opted in, the shipper's tracking-link
 * recipients) that the truck is about to reach a stop. Driven by the ETA the
 * routing job already stores: it adds no routing calls. Once per stop: the
 * notification's dedupe key and the email table's unique pair absorb every
 * later refresh below the threshold.
 */
@Injectable()
export class ApproachAlertsService {
  constructor(
    private readonly approach: ApproachAlertsRepository,
    private readonly outbox: OutboxWriter
  ) {}

  /** Call after a route to the delivery's next stop was stored. */
  async afterRouteStored(
    deliveryId: string,
    stopId: string,
    durationSeconds: number
  ) {
    if (durationSeconds * 1000 > ATTENTION_THRESHOLDS.approachingStopMs) {
      return;
    }

    await this.alert(deliveryId, stopId);
  }

  @Transactional()
  private async alert(deliveryId: string, stopId: string) {
    const context = await this.approach.findApproachContext(deliveryId, stopId);

    if (
      !context ||
      context.stop.arrivedAt !== null ||
      context.deliveryStatus !== "active"
    ) {
      return;
    }

    // Notifications decide who is told, after commit.
    await this.outbox.add(OUTBOX_TOPICS.stopApproaching, deliveryId, {
      version: 1,
      deliveryId,
      stopId,
      actorId: null,
    });

    if (!context.approachEmailsEnabled) {
      return;
    }

    await this.approach.queueEmails(deliveryId, stopId);

    // After commit, so the email worker reads the queued rows.
    await this.outbox.add(OUTBOX_TOPICS.approachEmailQueued, deliveryId, {
      version: 1,
      deliveryId,
    });
  }
}
