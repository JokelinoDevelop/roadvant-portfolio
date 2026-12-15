import { IdempotencyStorage } from "@nestjs/idempotency";
import { idempotencyStoreContract } from "@nestjs/idempotency/testing";
import { vi } from "vitest";

import { idempotencyKeys } from "@/core/database/schemas";
import { DrizzleIdempotencyStore } from "@/core/idempotency/drizzle-idempotency.store";

import { db } from "../../helpers/test-database";

// The production bug this catches: two retries of one POST both claiming the
// key (a double-created delivery), or a stale attempt overwriting the record
// of the retry that took over. The package's contract suite covers both,
// with concurrent callers against the real pooled connection.
describe("drizzle idempotency store (integration)", () => {
  const store = new DrizzleIdempotencyStore(db, new IdempotencyStorage());

  beforeEach(async () => {
    await db.delete(idempotencyKeys);
    vi.useFakeTimers({ toFake: ["Date"] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  for (const contractCase of idempotencyStoreContract(() => store, {
    advanceTime: (ms) => vi.setSystemTime(Date.now() + ms),
    concurrent: true,
  })) {
    it(contractCase.name, contractCase.run);
  }

  it("sweeps only expired rows", async () => {
    await store.acquire("expired", "owner-a", "fp", 1000);
    await store.acquire("live", "owner-b", "fp", 60_000);
    vi.setSystemTime(Date.now() + 5000);

    await store.sweep();

    const keys = await db
      .select({ key: idempotencyKeys.key })
      .from(idempotencyKeys);

    expect(keys).toEqual([{ key: "live" }]);
  });
});
