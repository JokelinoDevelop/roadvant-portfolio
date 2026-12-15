import * as Location from "expo-location";
import * as TaskManager from "expo-task-manager";
import { Platform } from "react-native";

import type { SamplingProfile } from "./tracking-proximity";
import { SAMPLING_PROFILES } from "./tracking-sampling";
import { TRACKING_TASK_NAME } from "./tracking-task-name";
import { TrackingCollectionError } from "./tracking.exceptions";

async function inspect() {
  if (Platform.OS === "web" || !(await TaskManager.isAvailableAsync())) {
    return {
      available: false,
      defined: false,
      registered: false,
      locationStarted: false,
    };
  }

  const [registered, locationStarted] = await Promise.all([
    TaskManager.isTaskRegisteredAsync(TRACKING_TASK_NAME),
    Location.hasStartedLocationUpdatesAsync(TRACKING_TASK_NAME),
  ]);

  return {
    available: true,
    defined: TaskManager.isTaskDefined(TRACKING_TASK_NAME),
    registered,
    locationStarted,
  };
}

/** Call only from an explicit foreground action in a development/standalone native build. */
async function requestPermissions() {
  if (Platform.OS === "web" || !(await TaskManager.isAvailableAsync())) {
    throw new TrackingCollectionError(
      "Background recording requires a native development or standalone build."
    );
  }

  const foreground = await Location.requestForegroundPermissionsAsync();

  if (foreground.status !== "granted") {
    throw new TrackingCollectionError(
      "Foreground location permission is required before recording."
    );
  }

  // The eventual product control must explain the Android settings trip before requesting this.
  const background = await Location.requestBackgroundPermissionsAsync();

  if (background.status !== "granted") {
    throw new TrackingCollectionError(
      "Background location permission is required. Allow background location in Settings."
    );
  }

  if (!(await Location.hasServicesEnabledAsync())) {
    throw new TrackingCollectionError(
      "Turn on location services before recording."
    );
  }
}

/** Whether recording may be restored without asking: never prompts the driver. */
async function hasPermissions() {
  if (Platform.OS === "web") {
    return false;
  }

  const [foreground, background] = await Promise.all([
    Location.getForegroundPermissionsAsync(),
    Location.getBackgroundPermissionsAsync(),
  ]);

  return foreground.status === "granted" && background.status === "granted";
}

/** Registers (or re-registers with new options) the location task for a profile. */
function startUpdates(profile: SamplingProfile) {
  const { intervalMs, highAccuracy } = SAMPLING_PROFILES[profile];

  return Location.startLocationUpdatesAsync(TRACKING_TASK_NAME, {
    accuracy: highAccuracy
      ? Location.Accuracy.High
      : Location.Accuracy.Balanced,
    timeInterval: intervalMs,
    distanceInterval: 0,
    deferredUpdatesInterval: intervalMs,
    pausesUpdatesAutomatically: false,
    showsBackgroundLocationIndicator: true,
    foregroundService: {
      notificationTitle: "Delivery recording active",
      notificationBody:
        "Your broker and their customers can see your location during this delivery. Stop recording in Roadvant.",
      killServiceOnDestroy: true,
    },
  });
}

async function start(profile: SamplingProfile = "normal") {
  await startUpdates(profile);

  const registration = await inspect();

  if (
    !registration.available ||
    !registration.defined ||
    !registration.registered ||
    !registration.locationStarted
  ) {
    throw new TrackingCollectionError(
      "Native location registration could not be confirmed."
    );
  }
}

/** Also used after partial startup; attempt teardown even if inspection itself fails. */
async function stop() {
  if (Platform.OS === "web") {
    return;
  }

  try {
    const registration = await inspect();

    if (!registration.registered && !registration.locationStarted) {
      return;
    }
  } catch {
    // Inspection cannot establish that collection is off; native teardown is still required.
  }

  await Location.stopLocationUpdatesAsync(TRACKING_TASK_NAME);
}

/**
 * Switches running collection to another profile (near a stop or not).
 * Nothing happens when collection is off; the next start uses the default.
 */
async function applyProfile(profile: SamplingProfile) {
  const registration = await inspect();

  if (registration.locationStarted) {
    await startUpdates(profile);
  }
}

export const trackingNative = {
  applyProfile,
  hasPermissions,
  inspect,
  requestPermissions,
  start,
  stop,
};
