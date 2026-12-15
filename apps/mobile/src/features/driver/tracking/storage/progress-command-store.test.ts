// @vitest-environment node
/// <reference types="node" />
import { describe, expect, it } from "vitest";

import { ProgressCommandStore } from "./progress-command-store";
import { openTestDatabase } from "./tracking-sqlite.test-utils";

const accountId = "10000000-0000-4000-8000-000000000001";
const otherAccountId = "10000000-0000-4000-8000-000000000002";
const requestId = "40000000-0000-4000-8000-000000000001";
const stopId = "60000000-0000-4000-8000-000000000001";
const otherStopId = "60000000-0000-4000-8000-000000000002";
const firstId = "50000000-0000-4000-8000-000000000001";
const secondId = "50000000-0000-4000-8000-000000000002";

const arrival = { accountId, requestId, action: "arrival", stopId } as const;

function sequentialIds(...ids: string[]) {
  return () => {
    const id = ids.shift();

    if (!id) {
      throw new Error("No more test IDs");
    }

    return id;
  };
}

describe("durable progress command identities", () => {
  it("reuses an unresolved identity across restarts so a retry replays", () => {
    const file = openTestDatabase();
    const createId = sequentialIds(firstId, secondId);

    const before = new ProgressCommandStore(file.db).commandIdFor(
      arrival,
      createId,
      1
    );

    const afterRestart = new ProgressCommandStore(file.db).commandIdFor(
      arrival,
      createId,
      2
    );

    expect(afterRestart).toBe(before);
    file.close();
  });

  it("keeps separate identities per stop, action and account", () => {
    const { db, close } = openTestDatabase();
    const store = new ProgressCommandStore(db);
    const createId = sequentialIds(firstId, secondId, firstId, secondId);

    const ids = [
      store.commandIdFor(arrival, createId, 1),
      store.commandIdFor({ ...arrival, stopId: otherStopId }, createId, 1),
    ];

    expect(new Set(ids).size).toBe(2);

    const forOtherAccount = new ProgressCommandStore(db);

    expect(
      forOtherAccount.commandIdFor(
        { ...arrival, accountId: otherAccountId },
        createId,
        1
      )
    ).toBe(firstId);

    expect(
      store.commandIdFor(
        { accountId, requestId, action: "complete", stopId: null },
        createId,
        1
      )
    ).toBe(secondId);

    close();
  });

  it("issues a new identity after resolution, and a late resolution cannot drop it", () => {
    const { db, close } = openTestDatabase();
    const store = new ProgressCommandStore(db);
    const createId = sequentialIds(firstId, secondId);

    const first = store.commandIdFor(arrival, createId, 1);
    store.resolve(arrival, first);

    const second = store.commandIdFor(arrival, createId, 2);
    expect(second).not.toBe(first);

    store.resolve(arrival, first);
    expect(store.commandIdFor(arrival, createId, 3)).toBe(second);

    close();
  });
});
