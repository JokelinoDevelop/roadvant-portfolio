import { Injectable } from "@nestjs/common";
import { OnOutboxMessage } from "@nestjs/outbox";

import {
  OUTBOX_CONSUMERS,
  OUTBOX_TOPICS,
  outboxPayloadSchemas,
} from "@/core/outbox/outbox-topics";

import { PushScheduler } from "./push.scheduler";

/**
 * Sends the driver pushes a change left pending for a delivery.
 * Only enqueues; the queue's processor does the work, with its own retries.
 * A failure to enqueue throws, so the relay retries the message.
 */
@Injectable()
export class DriverPushOutboxHandler {
  constructor(private readonly pushes: PushScheduler) {}

  @OnOutboxMessage(OUTBOX_TOPICS.deliveryPushesPending, {
    consumer: OUTBOX_CONSUMERS.driverPush,
  })
  // oxlint-disable-next-line anti-slop/no-unknown-parameters -- The relay hands over stored JSON; it is parsed on the next line.
  async handle(payload: unknown) {
    const { deliveryId } =
      outboxPayloadSchemas[OUTBOX_TOPICS.deliveryPushesPending].parse(payload);

    await this.pushes.enqueueForDelivery(deliveryId);
  }
}
