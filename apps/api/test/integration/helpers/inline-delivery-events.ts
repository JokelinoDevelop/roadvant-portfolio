import { Injectable } from "@nestjs/common";
import { ModuleRef } from "@nestjs/core";

import { DELIVERY_FACT_TOPICS } from "@/core/outbox/outbox-topics";
import type { OutboxPayload, OutboxTopic } from "@/core/outbox/outbox-topics";
import { OutboxWriter } from "@/core/outbox/outbox-writer.service";
import { DeliveryEventContextRepository } from "@/notifications/delivery-events/delivery-event-context.repository";
import { DeliveryEventNotifications } from "@/notifications/delivery-events/delivery-event-notifications.service";
import { NotificationRecipientsRepository } from "@/notifications/notification-recipients.repository";
import { NotificationWriterRepository } from "@/notifications/notification-writer.repository";
import { NotificationWriter } from "@/notifications/notification-writer.service";

const FACT_TOPICS = new Set<string>(DELIVERY_FACT_TOPICS);

/**
 * An outbox writer for integration tests of delivery rules: a delivery fact
 * goes straight to the notifications service, in the recording transaction,
 * so a test can assert the notifications a change leads to without running
 * the relay against the shared database. Other topics (queue work) are only
 * recorded. The relay path itself is covered by
 * `delivery-event-notifications.integration-test.ts` and the e2e suites.
 */
@Injectable()
export class InlineDeliveryEventsWriter {
  readonly recorded: { topic: OutboxTopic; key: string }[] = [];

  constructor(private readonly moduleRef: ModuleRef) {}

  async add<T extends OutboxTopic>(
    topic: T,
    key: string,
    payload: OutboxPayload<T>
  ) {
    this.recorded.push({ topic, key });

    if (FACT_TOPICS.has(topic)) {
      await this.moduleRef
        .get(DeliveryEventNotifications, { strict: false })
        .notify(topic, payload);
    }
  }
}

/** Providers for a testing module whose services record delivery facts. */
export const INLINE_DELIVERY_EVENT_PROVIDERS = [
  InlineDeliveryEventsWriter,
  { provide: OutboxWriter, useExisting: InlineDeliveryEventsWriter },
  DeliveryEventContextRepository,
  DeliveryEventNotifications,
  NotificationWriter,
  NotificationWriterRepository,
  NotificationRecipientsRepository,
];
