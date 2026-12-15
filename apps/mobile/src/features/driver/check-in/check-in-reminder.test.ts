import { describe, expect, it, vi } from "vitest";

import type { CheckInPrompt } from "../tracking/storage/check-in-prompt-store";
import { remindOfCheckInWhenStopped } from "./check-in-reminder";
import type { CheckInReminderDeps } from "./check-in-reminder";

const prompt: CheckInPrompt = {
  accountId: "driver-1",
  requestId: "6f0e1a2b-3c4d-4e5f-8a9b-0c1d2e3f4a5b",
  checkInId: "8d5f5a52-3d3e-4b6e-9f6f-1e2a3b4c5d6e",
  expiresAt: Date.parse("2026-11-18T12:05:00.000Z"),
  recentFixes: [],
};

const NOW = Date.parse("2026-11-18T12:00:00.000Z");

function fix(speed: number | null, secondsAgo = 0) {
  return {
    timestamp: NOW - secondsAgo * 1000,
    coords: { latitude: 41.99, longitude: 21.42, speed },
  };
}

function deps(overrides: Partial<CheckInReminderDeps> = {}) {
  return {
    now: () => Date.parse("2026-11-18T12:00:00.000Z"),
    pendingPrompt: () => prompt,
    savePrompt: vi.fn<(value: typeof prompt) => void>(),
    forgetPrompt: vi.fn<() => void>(),
    currentAccountId: () => "driver-1",
    notify: vi
      .fn<(value: typeof prompt) => Promise<void>>()
      .mockResolvedValue(),
    ...overrides,
  };
}

describe(remindOfCheckInWhenStopped, () => {
  it("reminds once when the phone has stayed stopped", async () => {
    const reminder = deps();

    await remindOfCheckInWhenStopped([fix(0.3, 60), fix(0.1)], reminder);

    expect(reminder.notify).toHaveBeenCalledExactlyOnceWith(prompt);
    expect(reminder.forgetPrompt).toHaveBeenCalledOnce();
  });

  it("waits while the truck moves or has only just halted", async () => {
    const reminder = deps();

    await remindOfCheckInWhenStopped([fix(18)], reminder);
    await remindOfCheckInWhenStopped([fix(0)], reminder);

    expect(reminder.notify).not.toHaveBeenCalled();
    expect(reminder.forgetPrompt).not.toHaveBeenCalled();
  });

  it("judges a stop across batches a minute apart", async () => {
    const reminder = deps({
      pendingPrompt: () => ({
        ...prompt,
        recentFixes: [
          {
            timestamp: NOW - 60_000,
            latitude: 41.99,
            longitude: 21.42,
            speed: 0,
          },
        ],
      }),
    });

    await remindOfCheckInWhenStopped([fix(0)], reminder);

    expect(reminder.notify).toHaveBeenCalledOnce();
  });

  it("keeps the reminder while the session has not loaded yet", async () => {
    const reminder = deps({ currentAccountId: () => null });

    await remindOfCheckInWhenStopped([fix(0, 60), fix(0)], reminder);

    expect(reminder.notify).not.toHaveBeenCalled();
    expect(reminder.forgetPrompt).not.toHaveBeenCalled();
  });

  it("drops an expired check-in's reminder without showing it", async () => {
    const reminder = deps({
      now: () => Date.parse("2026-11-18T12:06:00.000Z"),
    });

    await remindOfCheckInWhenStopped([fix(0)], reminder);

    expect(reminder.notify).not.toHaveBeenCalled();
    expect(reminder.forgetPrompt).toHaveBeenCalledOnce();
  });

  it("drops another account's reminder without showing it", async () => {
    const reminder = deps({ currentAccountId: () => "driver-2" });

    await remindOfCheckInWhenStopped([fix(0)], reminder);

    expect(reminder.notify).not.toHaveBeenCalled();
    expect(reminder.forgetPrompt).toHaveBeenCalledOnce();
  });
});
