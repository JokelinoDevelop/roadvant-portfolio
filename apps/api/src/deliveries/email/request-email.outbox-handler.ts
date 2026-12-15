import { Injectable } from "@nestjs/common";
import { OnOutboxMessage } from "@nestjs/outbox";

import {
  OUTBOX_CONSUMERS,
  OUTBOX_TOPICS,
  outboxPayloadSchemas,
} from "@/core/outbox/outbox-topics";

import { RequestEmailQueue } from "./request-email.queue";

/**
 * Queues the send of a driver request email whose dispatch was recorded.
 * Only enqueues; a failure to enqueue throws, so the relay retries. The
 * reconciler still covers a dispatch stuck in `sending` after its claim
 * expired.
 */
@Injectable()
export class RequestEmailOutboxHandler {
  constructor(private readonly queue: RequestEmailQueue) {}

  @OnOutboxMessage(OUTBOX_TOPICS.requestEmailQueued, {
    consumer: OUTBOX_CONSUMERS.requestEmail,
  })
  // oxlint-disable-next-line anti-slop/no-unknown-parameters -- The relay hands over stored JSON; it is parsed on the next line.
  async handle(payload: unknown) {
    const { dispatchId } =
      outboxPayloadSchemas[OUTBOX_TOPICS.requestEmailQueued].parse(payload);

    await this.queue.enqueue(dispatchId);
  }
}
