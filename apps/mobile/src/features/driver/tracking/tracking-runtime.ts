import { authClient } from "@/lib/auth-client";
import { logger } from "@/lib/logger";

import {
  proximityStore,
  trackingStore,
  trackingSyncQueue,
} from "./storage/tracking-database";
import { TrackingCollection } from "./tracking-collection";
import type { TrackingOwner } from "./tracking-collection";
import { trackingNative } from "./tracking-native";
import { samplingProfileFor } from "./tracking-proximity";
import { TrackingRecovery } from "./tracking-recovery";
import { TrackingSync } from "./tracking-sync";

// A final sync attempt must never hold sign-out hostage to a slow network.
const SIGN_OUT_SYNC_TIMEOUT_MS = 5000;

/**
 * Native collection as the runtime starts it: a (re)start near a stop begins
 * in the precise profile the proximity state calls for, and records it, so a
 * restored recording does not stay in the normal profile until the next
 * region event.
 */
const proximityAwareNative: typeof trackingNative = {
  ...trackingNative,
  start: async () => {
    const proximity = await proximityStore();
    const profile = samplingProfileFor(proximity.state(), Date.now());

    await trackingNative.start(profile);
    proximity.saveActiveProfile(profile);
  },
};

let appCollection: TrackingCollection | null = null;
let appSync: TrackingSync | null = null;
let appRecovery: TrackingRecovery | null = null;
// Starts and recovery both act on a session in `starting`; they must not interleave.
let exclusiveOperation: Promise<void> = Promise.resolve();

/** Resolves once `operation` settles; its caller handles any failure. */
async function settled(operation: Promise<unknown>) {
  try {
    await operation;
  } catch {
    // Reported to the caller of `operation`; the queue only waits for it.
  }
}

function runExclusively<T>(operation: () => Promise<T>) {
  const previous = exclusiveOperation;

  const next = (async () => {
    await previous;

    return operation();
  })();

  exclusiveOperation = settled(next);

  return next;
}

/**
 * The signed-in account, or null before the session loads. A headless background
 * launch has no loaded session, so sync waits for the app to open.
 */
function currentTrackingOwner(): TrackingOwner | null {
  const session = authClient.$store.atoms.session.get().data;

  if (!session) {
    return null;
  }

  return { accountId: session.user.id };
}

/**
 * The app's single tracking collection, independent of screens and QueryClient.
 * Requests use the configured generated SDK client, so authentication transport is unchanged.
 */
export async function trackingCollection() {
  const store = await trackingStore();

  appCollection ??= new TrackingCollection(
    store,
    currentTrackingOwner,
    proximityAwareNative
  );

  return appCollection;
}

/** The app's single sync runner; one instance keeps concurrent triggers in one run. */
export async function trackingSync() {
  const [store, queue] = await Promise.all([
    trackingStore(),
    trackingSyncQueue(),
  ]);

  appSync ??= new TrackingSync(
    store,
    queue,
    currentTrackingOwner,
    proximityAwareNative
  );

  return appSync;
}

async function trackingRecovery() {
  const store = await trackingStore();

  appRecovery ??= new TrackingRecovery(
    store,
    currentTrackingOwner,
    proximityAwareNative
  );

  return appRecovery;
}

/**
 * Flushes this account's pending stop first (the server slot must be free),
 * without waiting for a point backlog, then starts.
 */
export function startTracking(requestId: string) {
  return runExclusively(async () => {
    const sync = await trackingSync();
    await sync.flushStops();

    const collection = await trackingCollection();

    return collection.startTracking(requestId);
  });
}

/**
 * Reconciles retained work with native collection and the server on launch,
 * focus and account changes: stops another account's collector, then resolves
 * the signed-in account's interrupted start or lost collector.
 */
export function recoverTracking() {
  return runExclusively(async () => {
    const recovery = await trackingRecovery();
    await recovery.releaseForeignCollector();
    await recovery.recover();
  });
}

/**
 * Before signing out: stop this account's recording locally and try one bounded
 * final sync while still authorized. Never throws; whatever does not reach the
 * server stays queued until the same account signs in again.
 */
export async function prepareTrackingForSignOut(accountId: string) {
  try {
    const store = await trackingStore();
    const collector = store.collectorSession();

    if (collector?.accountId === accountId) {
      const collection = await trackingCollection();
      await collection.stopTracking(collector.id, "authentication_loss");
    }

    const sync = await trackingSync();

    await Promise.race([
      sync.syncNow(),
      // oxlint-disable-next-line promise/avoid-new -- React Native has no promise-based timer.
      new Promise((resolve) => {
        setTimeout(resolve, SIGN_OUT_SYNC_TIMEOUT_MS);
      }),
    ]);
  } catch (error) {
    logger.error("Could not finish delivery tracking before sign-out", error);
  }
}

/**
 * Stops locally first. Once the server acknowledges the stop, the session's
 * remaining points are uploaded; a pending stop waits for the next sync trigger.
 */
export async function stopTracking(sessionId: string) {
  const collection = await trackingCollection();
  const outcome = await collection.stopTracking(sessionId);

  if (outcome.serverStop === "acknowledged") {
    const sync = await trackingSync();
    await sync.syncNow();
  }

  return outcome;
}
