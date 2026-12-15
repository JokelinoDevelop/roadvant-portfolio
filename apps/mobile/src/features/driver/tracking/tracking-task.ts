import * as TaskManager from "expo-task-manager";

import { logger } from "@/lib/logger";

import { remindOfCheckInWhenStopped } from "../check-in/check-in-reminder";
import { checkInReminderDeps } from "../check-in/check-in-reminder-deps";
import { proximityStore, trackingStore } from "./storage/tracking-database";
import type { TrackingStore } from "./storage/tracking-store";
import { trackingNative } from "./tracking-native";
import type { SamplingProfile } from "./tracking-proximity";
import { proximityEventDeps } from "./tracking-proximity-deps";
import { syncSamplingProfile } from "./tracking-proximity-events";
import { trackingSync } from "./tracking-runtime";
import { TRACKING_TASK_NAME } from "./tracking-task-name";

type LocationBatch = { locations?: unknown[] };
type TrackingNativeStop = Pick<typeof trackingNative, "stop">;

/**
 * Persists one native location batch. Ownership, sampling, and stop boundaries are
 * enforced by the store. A storage failure stops native collection first, then
 * records a durable warning; if that write also fails, the rejection reaches
 * TaskManager's native error reporting rather than being swallowed.
 */
export async function recordLocationBatch(
  store: () => Promise<TrackingStore>,
  native: TrackingNativeStop,
  { data, error: nativeError }: TaskManager.TaskManagerTaskBody<LocationBatch>,
  profile: SamplingProfile = "normal"
) {
  if (nativeError) {
    const openStore = await store();

    openStore.warnCollectorSession("native_failure");

    return;
  }

  try {
    const openStore = await store();

    openStore.saveLocations(data.locations ?? [], Date.now(), profile);
  } catch (storageError) {
    const teardownError = await stopAfterStorageFailure(native);
    const openStore = await store();

    openStore.warnCollectorSession("storage_failure");

    throw teardownError
      ? new AggregateError(
          [storageError, teardownError],
          "Delivery location storage failed and native collection did not stop."
        )
      : storageError;
  }
}

async function stopAfterStorageFailure(native: TrackingNativeStop) {
  try {
    await native.stop();

    return null;
  } catch (teardownError) {
    return teardownError;
  }
}

/**
 * Location events double as sync triggers while recording. Upload starts only
 * after the batch is durably saved, and never after a storage failure.
 */
async function recordAndSync(
  body: TaskManager.TaskManagerTaskBody<LocationBatch>
) {
  const proximity = await proximityStore();

  // Fixes are spaced for the profile collection is running with.
  await recordLocationBatch(
    trackingStore,
    trackingNative,
    body,
    proximity.activeProfile()
  );

  await endExpiredPreciseSampling();
  await remindOfCheckIn(body.data.locations ?? []);

  const sync = await trackingSync();
  await sync.sync();
}

/** A precise period lingering after a departure ends on the next batch past it. */
async function endExpiredPreciseSampling() {
  try {
    await syncSamplingProfile(await proximityEventDeps(), Date.now());
  } catch (error) {
    // Collection keeps its current profile; the next batch tries again.
    logger.warn("Could not change the location sampling profile", error);
  }
}

/** A check-in seen while driving is prompted for once the phone stops. */
async function remindOfCheckIn(locations: unknown[]) {
  try {
    await remindOfCheckInWhenStopped(locations, await checkInReminderDeps());
  } catch (error) {
    // The check-in still waits on the delivery screen; the next batch tries again.
    logger.warn("Could not remind the driver of a check-in", error);
  }
}

// Defined at module scope so a headless launch can deliver fixes without React or QueryClient.
TaskManager.defineTask<LocationBatch>(TRACKING_TASK_NAME, recordAndSync);
