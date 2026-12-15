import { sql } from "drizzle-orm";

import { DrivingDistanceQueue } from "@/deliveries/routing/driving-distance.queue";

import { drainOutbox } from "../../../helpers/outbox";
import { db } from "../../../helpers/test-database";
import { createDeliveriesHarness } from "../../helpers/deliveries-harness";

type StoredMessage = {
  id: string;
  topic: string;
  payload: unknown;
  headers: unknown;
  key: string;
  created_at: string;
  available_at: string;
};

async function messagesFor(deliveryId: string) {
  const rows = await db.execute<StoredMessage>(
    sql`select id, topic, payload, headers, key, created_at, available_at
        from nest_outbox.messages where key = ${deliveryId}`
  );

  return rows.rows;
}

/** A second copy of a delivered message: what an at-least-once relay may do. */
async function redeliver(message: StoredMessage) {
  await db.execute(
    sql`insert into nest_outbox.messages
          (id, topic, payload, headers, key, created_at, available_at)
        values (${message.id}, ${message.topic}, ${JSON.stringify(message.payload)}::jsonb,
          ${JSON.stringify(message.headers)}::jsonb, ${message.key},
          ${message.created_at}, ${message.available_at})`
  );
}

describe("outbox relay (e2e)", () => {
  let harness: Awaited<ReturnType<typeof createDeliveriesHarness>>;

  beforeAll(async () => {
    harness = await createDeliveriesHarness();
    await harness.reset();
    // Messages left by earlier files are not what this file counts.
    await drainOutbox(harness.app);
  });

  afterAll(async () => {
    await harness.app.close();
  });

  it("records a change's work in its transaction and enqueues it once, after commit", async () => {
    const enqueue = vi.spyOn(
      harness.app.get(DrivingDistanceQueue),
      "enqueueDelivery"
    );

    try {
      const { id } = await harness.createDelivery("OUTBOX-1");

      const [stopsChanged, ...others] = await messagesFor(id);

      if (!stopsChanged) {
        throw new Error("The create wrote no outbox message");
      }

      expect(stopsChanged.topic).toBe("delivery.stops-changed");
      expect(others).toEqual([]);
      // Nothing is enqueued until the relay runs.
      expect(enqueue).not.toHaveBeenCalledWith(id);

      await drainOutbox(harness.app);

      expect(
        enqueue.mock.calls.filter(([deliveryId]) => deliveryId === id)
      ).toHaveLength(1);

      expect(await messagesFor(id)).toEqual([]);

      // Running the relay again, or delivering the same message a second
      // time, enqueues nothing more: the inbox records what each consumer
      // has handled.
      await drainOutbox(harness.app);
      await redeliver(stopsChanged);
      await drainOutbox(harness.app);

      expect(
        enqueue.mock.calls.filter(([deliveryId]) => deliveryId === id)
      ).toHaveLength(1);
    } finally {
      enqueue.mockRestore();
    }
  });
});
