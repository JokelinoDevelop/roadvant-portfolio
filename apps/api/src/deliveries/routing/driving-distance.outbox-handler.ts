import { Injectable } from "@nestjs/common";
import { OnOutboxMessage } from "@nestjs/outbox";

import {
  OUTBOX_CONSUMERS,
  OUTBOX_TOPICS,
  outboxPayloadSchemas,
} from "@/core/outbox/outbox-topics";

import { DrivingDistanceQueue } from "./driving-distance.queue";

/**
 * Recomputes the driving distance of a delivery whose stops changed.
 * Only enqueues; the queue's processor does the work, with its own retries.
 * A failure to enqueue throws, so the relay retries the message.
 */
@Injectable()
export class DrivingDistanceOutboxHandler {
  constructor(private readonly queue: DrivingDistanceQueue) {}

  @OnOutboxMessage(OUTBOX_TOPICS.deliveryStopsChanged, {
    consumer: OUTBOX_CONSUMERS.drivingDistance,
  })
  // oxlint-disable-next-line anti-slop/no-unknown-parameters -- The relay hands over stored JSON; it is parsed on the next line.
  async handle(payload: unknown) {
    const { deliveryId } =
      outboxPayloadSchemas[OUTBOX_TOPICS.deliveryStopsChanged].parse(payload);

    await this.queue.enqueueDelivery(deliveryId);
  }
}
