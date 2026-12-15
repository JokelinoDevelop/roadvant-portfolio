import { Injectable } from "@nestjs/common";
import { OnOutboxMessage } from "@nestjs/outbox";

import {
  OUTBOX_CONSUMERS,
  OUTBOX_TOPICS,
  outboxPayloadSchemas,
} from "@/core/outbox/outbox-topics";

import { GeofenceEvaluationQueue } from "./geofence-evaluation.queue";

/**
 * Replays geofence evaluation when a delivery's stops or next stop changed.
 * Only enqueues; the queue's processor does the work, with its own retries.
 * A failure to enqueue throws, so the relay retries the message.
 */
@Injectable()
export class GeofenceEvaluationOutboxHandler {
  constructor(private readonly queue: GeofenceEvaluationQueue) {}

  @OnOutboxMessage(
    [OUTBOX_TOPICS.deliveryStopsChanged, OUTBOX_TOPICS.deliveryNextStopChanged],
    {
      consumer: OUTBOX_CONSUMERS.geofenceEvaluation,
    }
  )
  // oxlint-disable-next-line anti-slop/no-unknown-parameters -- The relay hands over stored JSON; it is parsed on the next line.
  async handle(payload: unknown) {
    const { deliveryId } =
      outboxPayloadSchemas[OUTBOX_TOPICS.deliveryStopsChanged].parse(payload);

    await this.queue.enqueueAfterStopChange(deliveryId);
  }
}
