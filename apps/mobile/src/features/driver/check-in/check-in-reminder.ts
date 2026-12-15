import { z } from "zod";

import type { CheckInPrompt } from "../tracking/storage/check-in-prompt-store";
import { MOTION_WINDOW_MS, phoneMotion } from "./phone-motion";

/** A native location fix, as far as the reminder reads it. */
const locationSchema = z.object({
  timestamp: z.number(),
  coords: z.object({
    latitude: z.number(),
    longitude: z.number(),
    speed: z.number().nullable(),
  }),
});

export type CheckInReminderDeps = {
  now: () => number;
  pendingPrompt: () => CheckInPrompt | null;
  savePrompt: (prompt: CheckInPrompt) => void;
  forgetPrompt: () => void;
  currentAccountId: () => string | null;
  notify: (prompt: CheckInPrompt) => Promise<void>;
};

/**
 * Reminds the driver of a check-in they saw while driving, once a location
 * batch shows the phone has stopped: one local notification, then the
 * reminder is forgotten. An expired check-in's reminder, or one left by
 * another account on this phone, is dropped unseen. Runs in the background
 * location task.
 */
export async function remindOfCheckInWhenStopped(
  locations: readonly unknown[],
  deps: CheckInReminderDeps
) {
  const prompt = deps.pendingPrompt();

  if (!prompt) {
    return;
  }

  const accountId = deps.currentAccountId();

  // Before the session loads (a headless launch) the account is unknown: wait.
  if (accountId === null) {
    return;
  }

  if (prompt.accountId !== accountId || prompt.expiresAt <= deps.now()) {
    deps.forgetPrompt();

    return;
  }

  const fixes = locations.flatMap((location) => {
    const parsed = locationSchema.safeParse(location);

    return parsed.success
      ? [
          {
            timestamp: parsed.data.timestamp,
            latitude: parsed.data.coords.latitude,
            longitude: parsed.data.coords.longitude,
            speed: parsed.data.coords.speed,
          },
        ]
      : [];
  });

  const now = deps.now();

  // Two windows' worth, so the position held when the window began is kept.
  const recentFixes = [...prompt.recentFixes, ...fixes]
    .toSorted((left, right) => left.timestamp - right.timestamp)
    .filter((fix) => fix.timestamp >= now - 2 * MOTION_WINDOW_MS);

  // The same sustained rule as the screen, over fixes kept across batches.
  if (phoneMotion(recentFixes, now) !== "stationary") {
    deps.savePrompt({ ...prompt, recentFixes });

    return;
  }

  deps.forgetPrompt();
  await deps.notify(prompt);
}
