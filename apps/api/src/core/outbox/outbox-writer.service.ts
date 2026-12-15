import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import { Outbox } from "@nestjs/outbox";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";

import { outboxPayloadSchemas } from "./outbox-topics";
import type { OutboxTopic, OutboxPayload } from "./outbox-topics";

/**
 * Records work to do after the current transaction commits. The message is
 * written in that transaction, so it exists exactly when the change does; the
 * relay (worker processes) delivers it to the topic's handlers afterwards.
 *
 * Must run inside a transaction (`@Transactional()` or `withLockedDelivery`):
 * outside one the store refuses with `OutboxTransactionRequiredError`, which
 * is the point, since a message written outside the change could survive a
 * rollback.
 */
@Injectable()
export class OutboxWriter {
  constructor(
    private readonly outbox: Outbox,
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  async add<T extends OutboxTopic>(
    topic: T,
    key: string,
    payload: OutboxPayload<T>
  ) {
    await this.outbox.add(this.txHost.tx, {
      topic,
      key,
      payload: outboxPayloadSchemas[topic].parse(payload),
    });
  }
}
