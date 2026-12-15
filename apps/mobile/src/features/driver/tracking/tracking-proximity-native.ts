import * as Location from "expo-location";
import * as TaskManager from "expo-task-manager";
import { Platform } from "react-native";

import type { ProximityRegion } from "./tracking-proximity";
import { PROXIMITY_TASK_NAME } from "./tracking-task-name";

/**
 * OS region monitoring for proximity. Monitoring needs "Always" location; without
 * it (or on web, or in Expo Go) nothing is watched and tracking works as before.
 */
async function canWatch() {
  if (Platform.OS === "web" || !(await TaskManager.isAvailableAsync())) {
    return false;
  }

  const background = await Location.getBackgroundPermissionsAsync();

  return background.status === "granted";
}

/**
 * Replaces the watched regions (the OS keeps them across launches). An empty
 * list stops monitoring. Returns whether the regions are being watched.
 */
async function watchRegions(regions: ProximityRegion[]) {
  if (!(await canWatch())) {
    return false;
  }

  if (regions.length === 0) {
    if (await Location.hasStartedGeofencingAsync(PROXIMITY_TASK_NAME)) {
      await Location.stopGeofencingAsync(PROXIMITY_TASK_NAME);
    }

    return false;
  }

  await Location.startGeofencingAsync(PROXIMITY_TASK_NAME, regions);

  return true;
}

export const proximityNative = { watchRegions };
