// @vitest-environment node
import { describe, expect, it, vi } from "vitest";

import { openTestDatabase } from "./storage/tracking-sqlite.test-utils";
import { TrackingStore } from "./storage/tracking-store";
import { recordLocationBatch } from "./tracking-task";

// oxlint-disable-next-line vitest/prefer-import-in-mock -- Native module boundary.
vi.mock("expo-task-manager", () => ({ defineTask: vi.fn<() => void>() }));

// oxlint-disable-next-line vitest/prefer-import-in-mock -- The module-scope task opens the device database.
vi.mock("./storage/tracking-database", () => ({
  trackingStore: vi.fn<() => void>(),
  proximityStore: vi.fn<() => void>(),
}));

// oxlint-disable-next-line vitest/prefer-import-in-mock -- The module-scope task wires notifications and the auth-backed runtime.
vi.mock("./tracking-proximity-deps", () => ({
  proximityEventDeps: vi.fn<() => void>(),
}));

// oxlint-disable-next-line vitest/prefer-import-in-mock -- The reminder wires notifications and the auth client.
vi.mock("../check-in/check-in-reminder-deps", () => ({
  checkInReminderDeps: vi.fn<() => void>(),
}));

// oxlint-disable-next-line vitest/prefer-import-in-mock -- Native location APIs cannot run in Node.
vi.mock("./tracking-native", () => ({
  trackingNative: { stop: vi.fn<() => Promise<void>>() },
}));

// oxlint-disable-next-line vitest/prefer-import-in-mock -- The module-scope task wires the app's auth-backed sync runtime.
vi.mock("./tracking-runtime", () => ({
  trackingSync: vi.fn<() => void>(),
}));

const accountId = "10000000-0000-4000-8000-000000000001";
const id = "20000000-0000-4000-8000-000000000001";
const startedAt = Date.parse("2026-10-30T10:00:00.000Z");

const batch = (timestamp: number) => ({
  data: {
    locations: [
      {
        timestamp,
        coords: { latitude: 41.99, longitude: 21.43, accuracy: 12 },
      },
    ],
  },
  error: null,
  executionInfo: { eventId: "event", taskName: "task" },
});

function collectingStore() {
  const sqlite = openTestDatabase();
  const store = new TrackingStore(sqlite.db);

  store.beginStart({
    id,
    accountId,
    installationId: "30000000-0000-4000-8000-000000000001",
    requestId: "40000000-0000-4000-8000-000000000001",
    clientStartedAt: startedAt,
  });

  store.confirmStart({ accountId, sessionId: id }, startedAt);
  store.enableCollection({ accountId, sessionId: id });

  return { ...sqlite, store };
}

describe("background location task", () => {
  it("persists a native batch without React or QueryClient", async () => {
    const { store, close } = collectingStore();
    const native = { stop: vi.fn<() => Promise<void>>() };
    vi.spyOn(Date, "now").mockReturnValue(startedAt + 1000);

    try {
      await recordLocationBatch(
        () => Promise.resolve(store),
        native,
        batch(startedAt + 500)
      );

      expect(store.listPoints({ accountId, sessionId: id })).toHaveLength(1);
      expect(native.stop).not.toHaveBeenCalled();
    } finally {
      close();
      vi.restoreAllMocks();
    }
  });

  it("stops native collection and leaves a durable warning when a fix cannot be saved", async () => {
    const { store, client, close } = collectingStore();
    const native = { stop: vi.fn<() => Promise<void>>() };

    client.exec(
      "CREATE TRIGGER fail_fix BEFORE INSERT ON tracking_points BEGIN SELECT RAISE(ABORT, 'disk full'); END;"
    );

    try {
      await expect(
        recordLocationBatch(
          () => Promise.resolve(store),
          native,
          batch(startedAt)
        )
      ).rejects.toThrow("Tracking storage failed");

      expect(native.stop).toHaveBeenCalledOnce();

      expect(store.getSession({ accountId, sessionId: id })).toMatchObject({
        warning: "storage_failure",
        collecting: true,
      });
    } finally {
      close();
    }
  });
});
