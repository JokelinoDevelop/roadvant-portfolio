import { useEffect } from "react";

import { logger } from "@/lib/logger";

import type { NewCheckInPrompt } from "../tracking/storage/check-in-prompt-store";
import { checkInPromptStore } from "../tracking/storage/tracking-database";
import type { PhoneMotion } from "./phone-motion";

type OpenCheckIn = { id: string; expiresAt: string };

/**
 * Leaves the background location task a reminder while the driver sees a
 * check-in but is driving, so it can prompt them once they stop even with
 * the app in the background; forgets it once no check-in waits on this load.
 */
export function useCheckInReminder(
  userId: string,
  requestId: string,
  checkIn: OpenCheckIn | null | undefined,
  motion: PhoneMotion
) {
  const checkInId = checkIn?.id ?? null;
  const expiresAt = checkIn ? Date.parse(checkIn.expiresAt) : null;

  useEffect(() => {
    if (!(checkInId && expiresAt) || motion !== "moving") {
      return;
    }

    void rememberCheckIn({
      accountId: userId,
      requestId,
      checkInId,
      expiresAt,
    });
  }, [checkInId, expiresAt, motion, requestId, userId]);

  // `null` is a loaded answer: nothing waits on this load any more.
  // Seen stationary on screen, the sheet itself asks: no reminder is needed.
  const nothingWaits = checkIn === null || motion === "stationary";

  useEffect(() => {
    if (!nothingWaits) {
      return;
    }

    void forgetCheckIn(requestId);
  }, [nothingWaits, requestId]);
}

async function rememberCheckIn(prompt: NewCheckInPrompt) {
  try {
    const prompts = await checkInPromptStore();
    prompts.remember(prompt);
  } catch (error) {
    // The check-in still shows on this screen; only the reminder is lost.
    logger.warn("Could not save the check-in reminder", error);
  }
}

async function forgetCheckIn(requestId: string) {
  try {
    const prompts = await checkInPromptStore();

    if (prompts.pending()?.requestId === requestId) {
      prompts.forget();
    }
  } catch (error) {
    // A stale reminder expires with its check-in and is then dropped unseen.
    logger.warn("Could not clear the check-in reminder", error);
  }
}
