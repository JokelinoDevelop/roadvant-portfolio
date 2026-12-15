// @vitest-environment node
/// <reference types="node" />
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { openTestDatabase } from "./tracking-sqlite.test-utils";
import { TrackingStore } from "./tracking-store";

const accountId = "10000000-0000-4000-8000-000000000001";
const otherAccountId = "10000000-0000-4000-8000-000000000002";
const id = "20000000-0000-4000-8000-000000000001";
const otherSessionId = "20000000-0000-4000-8000-000000000002";
const thirdSessionId = "20000000-0000-4000-8000-000000000003";
const installationId = "30000000-0000-4000-8000-000000000001";
const requestId = "40000000-0000-4000-8000-000000000001";
const commandId = "50000000-0000-4000-8000-000000000001";
const startedAt = Date.parse("2026-10-30T10:00:00.000Z");

const intent = {
  accountId,
  id,
  installationId,
  requestId,
  clientStartedAt: startedAt,
};

const fix = (timestamp: number, accuracy: number | null = 8) => ({
  timestamp,
  coords: { latitude: 41.99, longitude: 21.43, accuracy },
});

function start(store: TrackingStore) {
  store.beginStart(intent);
  store.confirmStart({ accountId, sessionId: id }, startedAt + 500);
  store.enableCollection({ accountId, sessionId: id });
}

describe("durable tracking store", () => {
  it("saves the first fresh fix and 60-second boundaries, with stable sequences and low accuracy", () => {
    const { db, close } = openTestDatabase();

    try {
      const store = new TrackingStore(db);
      start(store);

      store.saveLocations(
        [
          fix(startedAt - 1),
          fix(startedAt),
          fix(startedAt),
          fix(startedAt + 54_999),
          fix(startedAt + 59_700, 900),
          fix(startedAt + 119_000, null),
          fix(startedAt + 300_001),
        ],
        startedAt + 180_000
      );

      expect(store.listPoints({ accountId, sessionId: id })).toStrictEqual([
        {
          sessionId: id,
          sequence: 0,
          clientCapturedAt: startedAt,
          latitude: 41.99,
          longitude: 21.43,
          accuracy: 8,
        },
        {
          sessionId: id,
          sequence: 1,
          clientCapturedAt: startedAt + 59_700,
          latitude: 41.99,
          longitude: 21.43,
          accuracy: 900,
        },
        {
          sessionId: id,
          sequence: 2,
          clientCapturedAt: startedAt + 119_000,
          latitude: 41.99,
          longitude: 21.43,
          accuracy: null,
        },
      ]);
    } finally {
      close();
    }
  });

  it("rejects callbacks after a durable stop, even captures taken before stop", () => {
    const { db, close } = openTestDatabase();

    try {
      const store = new TrackingStore(db);
      start(store);
      store.saveLocations([fix(startedAt)], startedAt);

      store.stop(
        { accountId, sessionId: id },
        { reason: "driver_stop", stoppedAt: startedAt + 90_000, commandId }
      );

      store.saveLocations(
        [fix(startedAt + 60_000), fix(startedAt + 120_000)],
        startedAt + 120_000
      );

      expect(store.listPoints({ accountId, sessionId: id })).toHaveLength(1);

      expect(store.getSession({ accountId, sessionId: id })).toMatchObject({
        stoppedAt: startedAt + 90_000,
        stopCommandId: commandId,
        stopAcknowledged: false,
      });
    } finally {
      close();
    }
  });

  it("keeps another account from reading, stopping, or replacing retained work", () => {
    const { db, close } = openTestDatabase();

    try {
      const store = new TrackingStore(db);
      start(store);
      store.saveLocations([fix(startedAt)], startedAt);

      expect(
        store.getSession({ accountId: otherAccountId, sessionId: id })
      ).toBeNull();

      expect(
        store.listPoints({ accountId: otherAccountId, sessionId: id })
      ).toStrictEqual([]);

      expect(() =>
        store.stop(
          { accountId: otherAccountId, sessionId: id },
          { reason: "driver_stop", stoppedAt: startedAt, commandId }
        )
      ).toThrow("unavailable for this account");

      expect(() =>
        store.beginStart({
          ...intent,
          accountId: otherAccountId,
          id: commandId,
        })
      ).toThrow("still open on this phone");

      expect(
        store.getSession({ accountId, sessionId: id })?.stoppedAt
      ).toBeNull();
    } finally {
      close();
    }
  });

  it("lets another account start while one account's stop is still pending", () => {
    const { db, close } = openTestDatabase();

    try {
      const store = new TrackingStore(db);
      start(store);

      // The pending stop holds only this driver's server slot.
      store.stop(
        { accountId, sessionId: id },
        {
          reason: "authentication_loss",
          stoppedAt: startedAt,
          commandId,
        }
      );

      store.beginStart({
        ...intent,
        accountId: otherAccountId,
        id: otherSessionId,
      });

      expect(store.unresolvedSession(accountId)?.id).toBe(id);
      expect(store.unresolvedSession(otherAccountId)?.id).toBe(otherSessionId);

      expect(() => store.beginStart({ ...intent, id: thirdSessionId })).toThrow(
        "still open on this phone"
      );
    } finally {
      close();
    }
  });

  it("reloads file-backed fixes, stop identity, and installation after a process restart", () => {
    const directory = mkdtempSync(path.join(tmpdir(), "roadvant-tracking-"));
    const filename = path.join(directory, "tracking.db");

    try {
      const first = openTestDatabase(filename);
      const store = new TrackingStore(first.db);
      expect(store.installationId(() => installationId)).toBe(installationId);
      start(store);
      store.saveLocations([fix(startedAt)], startedAt);
      first.close();
      const second = openTestDatabase(filename);
      const restored = new TrackingStore(second.db);
      restored.saveLocations([fix(startedAt + 60_000)], startedAt + 60_000);

      restored.stop(
        { accountId, sessionId: id },
        { reason: "driver_stop", stoppedAt: startedAt + 90_000, commandId }
      );

      second.close();
      const third = openTestDatabase(filename);
      const stopped = new TrackingStore(third.db);
      expect(stopped.installationId(() => requestId)).toBe(installationId);
      stopped.saveLocations([fix(startedAt + 120_000)], startedAt + 120_000);

      expect(
        stopped
          .listPoints({ accountId, sessionId: id })
          .map((point) => point.sequence)
      ).toStrictEqual([0, 1]);

      expect(
        stopped.getSession({ accountId, sessionId: id })?.stopCommandId
      ).toBe(commandId);

      expect(() => stopped.beginStart({ ...intent, id: commandId })).toThrow(
        "has not reached the server"
      );

      third.close();
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it("discards malformed fixes without losing valid neighbors and sorts native batches", () => {
    const { db, close } = openTestDatabase();

    try {
      const store = new TrackingStore(db);
      start(store);

      store.saveLocations(
        [
          fix(startedAt + 60_000),
          {
            timestamp: startedAt,
            coords: { latitude: 91, longitude: 0, accuracy: 0 },
          },
          fix(startedAt),
          fix(startedAt + 120_000, -1),
          { timestamp: Number.NaN },
        ],
        startedAt + 120_000
      );

      expect(
        store
          .listPoints({ accountId, sessionId: id })
          .map((point) => point.clientCapturedAt)
      ).toStrictEqual([startedAt, startedAt + 60_000]);
    } finally {
      close();
    }
  });

  it("rolls back a failed point write without consuming a sequence", () => {
    const { db, client, close } = openTestDatabase();

    try {
      const store = new TrackingStore(db);
      start(store);

      client.exec(
        "CREATE TRIGGER fail_fix BEFORE INSERT ON tracking_points BEGIN SELECT RAISE(ABORT, 'disk full'); END;"
      );

      expect(() => store.saveLocations([fix(startedAt)], startedAt)).toThrow(
        "Tracking storage failed"
      );

      client.exec("DROP TRIGGER fail_fix");
      store.saveLocations([fix(startedAt)], startedAt);

      expect(
        store
          .listPoints({ accountId, sessionId: id })
          .map((point) => point.sequence)
      ).toStrictEqual([0]);
    } finally {
      close();
    }
  });
});
