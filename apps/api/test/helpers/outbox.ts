import type { INestApplicationContext } from "@nestjs/common";
import { OutboxRelay } from "@nestjs/outbox";

const MAX_BATCHES = 50;

/**
 * Delivers every outbox message now. The suites run with `OUTBOX_RELAY=off`,
 * so a test that asserts post-commit work (queued jobs) drains the outbox
 * first, deterministically, instead of waiting for a poll.
 */
export async function drainOutbox(app: INestApplicationContext) {
  const relay = app.get(OutboxRelay);

  for (let batch = 0; batch < MAX_BATCHES; batch += 1) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- One batch after the other until nothing is claimed.
    const { claimed } = await relay.runOnce();

    if (claimed === 0) {
      return;
    }
  }

  throw new Error(`The outbox still had messages after ${MAX_BATCHES} batches`);
}
