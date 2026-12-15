import { useEffect, useState } from "react";

import { logger } from "@/lib/logger";

import { trackingStore } from "./storage/tracking-database";
import type { LocalTrackingSession } from "./storage/tracking-store-schema";

const REFRESH_INTERVAL_MS = 2000;

type LocalPoint = { latitude: number; longitude: number };

export type LocalTrackingSnapshot = {
  /** This account's latest session for the delivery on this phone, resolved or not. */
  session: LocalTrackingSession | null;
  /** Saved points not yet uploaded, oldest first; the server path holds the rest. */
  pendingPoints: LocalPoint[];
  now: number;
};

const emptySnapshot = (): LocalTrackingSnapshot => ({
  session: null,
  pendingPoints: [],
  now: Date.now(),
});

/**
 * Reads this phone's recording state for one delivery. Location callbacks and
 * sync write to SQLite outside React, so the snapshot is re-read on a short
 * interval while the screen is mounted. Never exposes another account's work.
 */
export function useLocalTracking(
  accountId: string,
  requestId: string,
  enabled: boolean
) {
  const [snapshot, setSnapshot] = useState(emptySnapshot);

  useEffect(() => {
    if (!enabled || !accountId) {
      return;
    }

    let cancelled = false;

    async function refresh() {
      const next = await readSnapshot(accountId, requestId);

      if (!cancelled) {
        setSnapshot(next);
      }
    }

    void refresh();

    const timer = setInterval(() => {
      void refresh();
    }, REFRESH_INTERVAL_MS);

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [accountId, requestId, enabled]);

  return snapshot;
}

async function readSnapshot(
  accountId: string,
  requestId: string
): Promise<LocalTrackingSnapshot> {
  try {
    const store = await trackingStore();
    const session = store.latestSession(accountId, requestId);

    const pendingPoints = session
      ? store
          .listPoints({ accountId, sessionId: session.id })
          .map(({ latitude, longitude }) => ({ latitude, longitude }))
      : [];

    return { session, pendingPoints, now: Date.now() };
  } catch (error) {
    // Storage failures surface through recording controls; the map keeps working.
    logger.warn("Could not read local tracking state", error);

    return emptySnapshot();
  }
}
