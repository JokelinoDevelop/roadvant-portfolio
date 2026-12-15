import * as Notifications from "expo-notifications";

import { authClient } from "@/lib/auth-client";

import { proximityStore, trackingStore } from "./storage/tracking-database";
import { trackingNative } from "./tracking-native";
import type { ProximityEventDeps } from "./tracking-proximity-events";
import { startTracking, trackingSync } from "./tracking-runtime";
import { trackingSessionStatus } from "./tracking-session-status";

/** The app's real dependencies for region events. */
export async function proximityEventDeps(): Promise<ProximityEventDeps> {
  const [proximity, store] = await Promise.all([
    proximityStore(),
    trackingStore(),
  ]);

  return {
    proximity,
    isRecording: () => {
      const collector = store.collectorSession();

      return (
        collector !== null && trackingSessionStatus(collector) === "recording"
      );
    },
    applyProfile: trackingNative.applyProfile,
    sync: async () => {
      const sync = await trackingSync();
      await sync.sync();
    },
    currentAccountId: () =>
      authClient.$store.atoms.session.get().data?.user.id ?? null,
    startTracking: async (requestId) => {
      await startTracking(requestId);
    },
    notify: async ({ title, body, requestId }) => {
      await Notifications.scheduleNotificationAsync({
        content: { title, body, data: { kind: "near_pickup", requestId } },
        trigger: null,
      });
    },
  };
}
