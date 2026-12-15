import { randomUUID } from "node:crypto";

import { TransactionHost } from "@nestjs-cls/transactional";
import { OutboxTransactionRequiredError } from "@nestjs/outbox";
import { Test } from "@nestjs/testing";
import type { TestingModule } from "@nestjs/testing";
import { sql } from "drizzle-orm";

import { CoreClsModule } from "@/core/cls/cls.module";
import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import { OUTBOX_TOPICS } from "@/core/outbox/outbox-topics";
import { OutboxWriter } from "@/core/outbox/outbox-writer.service";
import { CoreOutboxModule } from "@/core/outbox/outbox.module";
import { CoreQueueModule } from "@/core/queue/queue.module";

import { db } from "../../../helpers/test-database";

async function messagesFor(deliveryId: string) {
  const rows = await db.execute<{ topic: string }>(
    sql`select topic from nest_outbox.messages where key = ${deliveryId}`
  );

  return rows.rows.map(({ topic }) => topic);
}

describe("OutboxWriter (integration)", () => {
  let moduleRef: TestingModule;
  let writer: OutboxWriter;
  let txHost: TransactionHost<DrizzleTransactionAdapter>;

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [CoreClsModule, CoreQueueModule, CoreOutboxModule],
    }).compile();

    // Runs the store's own migration (outside production) and its checks.
    await moduleRef.init();

    writer = moduleRef.get(OutboxWriter);
    txHost = moduleRef.get(TransactionHost);
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  it("writes the message with the transaction that commits", async () => {
    const deliveryId = randomUUID();

    await txHost.withTransaction(() =>
      writer.add(OUTBOX_TOPICS.deliveryStopsChanged, deliveryId, {
        version: 1,
        deliveryId,
      })
    );

    expect(await messagesFor(deliveryId)).toEqual(["delivery.stops-changed"]);
  });

  it("leaves no message when the transaction rolls back", async () => {
    const deliveryId = randomUUID();

    await expect(
      txHost.withTransaction(async () => {
        await writer.add(OUTBOX_TOPICS.deliveryPushesPending, deliveryId, {
          version: 1,
          deliveryId,
        });

        throw new Error("the change failed");
      })
    ).rejects.toThrow("the change failed");

    expect(await messagesFor(deliveryId)).toEqual([]);
  });

  it("refuses to write outside a transaction, where a message could outlive a rolled-back change", async () => {
    const deliveryId = randomUUID();

    await expect(
      writer.add(OUTBOX_TOPICS.deliveryPushesPending, deliveryId, {
        version: 1,
        deliveryId,
      })
    ).rejects.toBeInstanceOf(OutboxTransactionRequiredError);
  });
});
