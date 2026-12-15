import { focusManager, onlineManager } from "@tanstack/react-query";
import { Platform } from "react-native";

import { authClient } from "@/lib/auth-client";
import { logger } from "@/lib/logger";

import { recoverTracking, trackingSync } from "./tracking-runtime";
import type { TrackingSync, TrackingSyncOutcome } from "./tracking-sync";

let isListening = false;

/**
 * Retries queued tracking work when success becomes likely: reconnection, app
 * focus, and sign-in (including the original account returning). Focus and
 * account changes also run recovery first, which detects a lost collector or an
 * account that no longer owns the open session. Location callbacks trigger sync
 * separately. Call once from root composition.
 */
export function listenForTrackingSync() {
  if (isListening || Platform.OS === "web") {
    return;
  }

  isListening = true;

  onlineManager.subscribe((isOnline) => {
    if (isOnline) {
      void runTrackingSync((sync) => sync.syncNow());
    }
  });

  // Undefined until the session first settles, so app launch counts as a change.
  let signedInAccountId: string | null | undefined;

  focusManager.subscribe((isFocused) => {
    if (!isFocused) {
      return;
    }

    // Recovery may stop another account's collector; an unsettled session
    // (still loading, or offline at launch) must never look like a sign-out.
    if (signedInAccountId === undefined) {
      void runTrackingSync((sync) => sync.sync());
    } else {
      void recoverThenSync((sync) => sync.sync());
    }
  });

  // Nanostores calls this immediately with the current session, then on every change.
  authClient.$store.atoms.session.subscribe(({ data, error, isPending }) => {
    // A pending session (app launch) or a failed lookup (offline) proves nothing
    // about sign-out; only a settled answer or a 401 does.
    if (isPending || (!data && error && error.status !== 401)) {
      return;
    }

    const accountId = data?.user.id ?? null;

    if (accountId !== signedInAccountId) {
      signedInAccountId = accountId;
      void recoverThenSync((sync) => sync.syncNow());
    }
  });
}

async function recoverThenSync(
  run: (sync: TrackingSync) => Promise<TrackingSyncOutcome>
) {
  try {
    await recoverTracking();
  } catch (error) {
    logger.error("Delivery tracking recovery failed", error);
  }

  await runTrackingSync(run);
}

/** Network failures are absorbed by sync; anything reaching here is a local defect. */
async function runTrackingSync(
  run: (sync: TrackingSync) => Promise<TrackingSyncOutcome>
) {
  try {
    const sync = await trackingSync();
    await run(sync);
  } catch (error) {
    logger.error("Delivery tracking sync failed", error);
  }
}
