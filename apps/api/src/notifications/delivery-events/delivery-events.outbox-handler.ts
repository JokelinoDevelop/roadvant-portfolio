import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import { OnOutboxMessage } from "@nestjs/outbox";
import type { OutboxHandlerContext } from "@nestjs/outbox";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import {
  DELIVERY_FACT_TOPICS,
  OUTBOX_CONSUMERS,
} from "@/core/outbox/outbox-topics";

import { DeliveryEventNotifications } from "./delivery-event-notifications.service";

/**
 * Turns delivery facts into notifications. The notification rows and the
 * inbox record commit in one transaction (`processInTransaction`), so a fact
 * delivered twice, or retried after a crash, notifies once. The built-in
 * inbox is off for that reason: it would record the message outside the
 * transaction.
 */
@Injectable()
export class DeliveryEventsOutboxHandler {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>,
    private readonly notifications: DeliveryEventNotifications
  ) {}

  @OnOutboxMessage([...DELIVERY_FACT_TOPICS], {
    consumer: OUTBOX_CONSUMERS.deliveryNotifications,
    inbox: false,
  })
  // oxlint-disable-next-line anti-slop/no-unknown-parameters -- The relay hands over stored JSON; `notify` parses it per topic.
  async handle(payload: unknown, context: OutboxHandlerContext) {
    await this.txHost.withTransaction(async () => {
      await context.processInTransaction(this.txHost.tx, () =>
        this.notifications.notify(context.message.topic, payload)
      );
    });
  }
}
