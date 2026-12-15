import { Injectable } from "@nestjs/common";

import { PushQueue } from "./push.queue";
import { PushRepository } from "./push.repository";

/** Queues a delivery's pending driver pushes, from its outbox handler. */
@Injectable()
export class PushScheduler {
  constructor(
    private readonly pushes: PushRepository,
    private readonly queue: PushQueue
  ) {}

  /**
   * Queues the delivery's pending pushes. Throws when it cannot, so the
   * outbox retries; the reconciler still queues anything left pending.
   */
  async enqueueForDelivery(deliveryId: string) {
    const pushIds = await this.pushes.findPendingIdsForDelivery(deliveryId);

    await Promise.all(pushIds.map((pushId) => this.queue.enqueue(pushId)));
  }
}
