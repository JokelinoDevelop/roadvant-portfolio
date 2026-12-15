import { Injectable } from "@nestjs/common";
import { OnOutboxMessage } from "@nestjs/outbox";

import {
  OUTBOX_CONSUMERS,
  OUTBOX_TOPICS,
  outboxPayloadSchemas,
} from "@/core/outbox/outbox-topics";

import { ApproachEmailQueue } from "./approach-email.queue";

/**
 * Queues the approach emails an alert recorded. Only enqueues; a failure to
 * enqueue throws, so the relay retries.
 */
@Injectable()
export class ApproachEmailOutboxHandler {
  constructor(private readonly queue: ApproachEmailQueue) {}

  @OnOutboxMessage(OUTBOX_TOPICS.approachEmailQueued, {
    consumer: OUTBOX_CONSUMERS.approachEmail,
  })
  // oxlint-disable-next-line anti-slop/no-unknown-parameters -- The relay hands over stored JSON; it is parsed on the next line.
  async handle(payload: unknown) {
    outboxPayloadSchemas[OUTBOX_TOPICS.approachEmailQueued].parse(payload);

    await this.queue.enqueuePending();
  }
}
