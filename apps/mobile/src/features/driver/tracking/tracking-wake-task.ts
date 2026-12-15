import * as Location from "expo-location";
import * as Notifications from "expo-notifications";
import * as TaskManager from "expo-task-manager";
import { Platform } from "react-native";

import { authClient } from "@/lib/auth-client";
import { logger } from "@/lib/logger";

import { proximityStore, trackingStore } from "./storage/tracking-database";
import { trackingNative } from "./tracking-native";
import { recoverTracking, trackingSync } from "./tracking-runtime";
import { TRACKING_WAKE_TASK_NAME } from "./tracking-task-name";
import { handleTrackingWake } from "./tracking-wake";
import type { TrackingWakeDeps } from "./tracking-wake";

/** iOS gives a background push about 30 seconds; the fix must leave time to upload. */
const WAKE_FIX_TIMEOUT_MS = 10_000;

/** The app's real dependencies for a silent wake, around the phone's collector session. */
function wakeDeps(
  collector: { id: string; accountId: string } | null
): TrackingWakeDeps {
  return {
    currentAccountId: () =>
      authClient.$store.atoms.session.get().data?.user.id ?? null,
    collectorSession: () => collector,
    recover: recoverTracking,
    captureFix: captureWakeFix,
    sync: async () => {
      const sync = await trackingSync();
      await sync.syncNow();
    },
  };
}

/** One fix saved for the recording session, if native collection is running. */
async function captureWakeFix() {
  const registration = await trackingNative.inspect();

  if (!registration.locationStarted) {
    return;
  }

  const fix = await Promise.race([
    Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }),
    // oxlint-disable-next-line promise/avoid-new -- getCurrentPositionAsync has no timeout of its own.
    new Promise<null>((resolve) => {
      setTimeout(() => resolve(null), WAKE_FIX_TIMEOUT_MS);
    }),
  ]);

  if (!fix) {
    return;
  }

  const [store, proximity] = await Promise.all([
    trackingStore(),
    proximityStore(),
  ]);

  store.saveLocations([fix], Date.now(), proximity.activeProfile());
}

async function runWake(
  body: TaskManager.TaskManagerTaskBody<Notifications.NotificationTaskPayload>
) {
  try {
    const store = await trackingStore();
    const collector = store.collectorSession();

    const outcome = await handleTrackingWake(
      body.data,
      wakeDeps(
        collector && { id: collector.id, accountId: collector.accountId }
      )
    );

    return outcome === "handled"
      ? Notifications.BackgroundNotificationTaskResult.NewData
      : Notifications.BackgroundNotificationTaskResult.NoData;
  } catch (error) {
    // The server wakes again later, and a lost location still asks for a check-in.
    logger.warn("Could not handle a tracking wake-up", error);

    return Notifications.BackgroundNotificationTaskResult.Failed;
  }
}

// Defined and registered at module scope so a background launch can run it.
TaskManager.defineTask<Notifications.NotificationTaskPayload>(
  TRACKING_WAKE_TASK_NAME,
  runWake
);

async function registerWakeTask() {
  try {
    await Notifications.registerTaskAsync(TRACKING_WAKE_TASK_NAME);
  } catch (error) {
    // Without it the phone is not woken; a lost location still asks for a check-in.
    logger.warn("Could not register the tracking wake-up task", error);
  }
}

if (Platform.OS !== "web") {
  void registerWakeTask();
}
