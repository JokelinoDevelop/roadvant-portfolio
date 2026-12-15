import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import { Linking, Platform } from "react-native";
import { z } from "zod";

import { notificationTarget, pushDataSchema } from "./notification-routing";
import type { PushPermission } from "./push-registration-plan";

const projectIdSchema = z.string().min(1);

/** The Android channel the API sends driver pushes on. */
const DRIVER_CHANNEL_ID = "deliveries";

/**
 * The path on screen, kept by `useVisiblePath`. A push about that screen
 * shows no banner: the screen refreshes instead. It holds a route, never
 * account data, so it is safe as module state across sessions.
 */
let visiblePath: string | null = null;

export function setVisiblePath(path: string | null) {
  visiblePath = path;
}

Notifications.setNotificationHandler({
  handleNotification: (notification) => {
    const pushData = pushDataSchema.safeParse(
      notification.request.content.data
    );

    const showBanner =
      !pushData.success ||
      notificationTarget(pushData.data).path !== visiblePath;

    return Promise.resolve({
      shouldShowBanner: showBanner,
      shouldShowList: true,
      shouldPlaySound: showBanner,
      shouldSetBadge: false,
    });
  },
});

/** Creates the Android channel; iOS has none. Safe to call on every start. */
export async function prepareNotificationChannel() {
  if (Platform.OS !== "android") {
    return;
  }

  await Notifications.setNotificationChannelAsync(DRIVER_CHANNEL_ID, {
    name: "Loads and messages",
    importance: Notifications.AndroidImportance.HIGH,
  });
}

export async function readPushPermission(): Promise<PushPermission> {
  const { status } = await Notifications.getPermissionsAsync();

  return status;
}

/**
 * Asks for notification permission, or opens Settings when the system will
 * no longer show its prompt. Returns the permission afterwards.
 */
export async function requestPushPermission(): Promise<PushPermission> {
  const current = await Notifications.getPermissionsAsync();

  if (current.status === "granted") {
    return "granted";
  }

  if (!current.canAskAgain) {
    await Linking.openSettings();

    return current.status;
  }

  const { status } = await Notifications.requestPermissionsAsync();

  return status;
}

/** The EAS project Expo push tokens are issued for; unset in Expo Go dev setups. */
export function pushProjectId(): string | undefined {
  const projectId = projectIdSchema.safeParse(
    Constants.expoConfig?.extra?.eas?.projectId ??
      Constants.easConfig?.projectId
  );

  return projectId.success ? projectId.data : undefined;
}

export async function expoPushToken(projectId: string) {
  const { data } = await Notifications.getExpoPushTokenAsync({ projectId });

  return data;
}
