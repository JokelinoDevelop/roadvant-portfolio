import * as Battery from "expo-battery";
import * as Location from "expo-location";
import { useEffect, useRef, useState } from "react";
import { AppState, Linking, Platform } from "react-native";
import Toast from "react-native-toast-message";

import { trackingNative } from "./tracking-native";

export type LocationAccess = "always" | "while_using" | "off";

export type BatteryOptimization = "restricted" | "unrestricted";

export type RecordingReadiness =
  | "recording"
  | "ready"
  | "needs_location"
  | "services_off"
  | "unsupported";

export type TrackingReadiness = {
  location: LocationAccess;
  /** Android only; null on iOS, where the system does not restrict this way. */
  batteryOptimization: BatteryOptimization | null;
  recording: RecordingReadiness;
};

/** `loading` until the first read; `failed` when the device would not answer. */
export type TrackingReadinessState =
  | { status: "loading" }
  | { status: "failed" }
  | { status: "ready"; readiness: TrackingReadiness };

async function readLocationAccess(): Promise<LocationAccess> {
  const foreground = await Location.getForegroundPermissionsAsync();

  if (foreground.status !== "granted") {
    return "off";
  }

  const background = await Location.getBackgroundPermissionsAsync();

  return background.status === "granted" ? "always" : "while_using";
}

async function readBatteryOptimization(): Promise<BatteryOptimization | null> {
  if (Platform.OS !== "android") {
    return null;
  }

  return (await Battery.isBatteryOptimizationEnabledAsync())
    ? "restricted"
    : "unrestricted";
}

/**
 * Whether background recording could start now, from the same native checks
 * the recorder uses: an active location task means recording, "Always"
 * location with services on means ready.
 */
async function readRecordingReadiness(
  location: LocationAccess
): Promise<RecordingReadiness> {
  const native = await trackingNative.inspect();

  if (!native.available) {
    return "unsupported";
  }

  if (native.locationStarted) {
    return "recording";
  }

  if (location !== "always") {
    return "needs_location";
  }

  return (await Location.hasServicesEnabledAsync()) ? "ready" : "services_off";
}

async function readTrackingReadiness(): Promise<TrackingReadiness> {
  const location = await readLocationAccess();

  const [batteryOptimization, recording] = await Promise.all([
    readBatteryOptimization(),
    readRecordingReadiness(location),
  ]);

  return { location, batteryOptimization, recording };
}

/**
 * The phone's readiness to record deliveries in the background. Re-read each
 * time the app returns to the foreground, since the driver fixes these in the
 * system Settings app, and on demand after an in-app permission prompt.
 */
export function useTrackingReadiness() {
  const [state, setState] = useState<TrackingReadinessState>({
    status: "loading",
  });

  const refreshRef = useRef<(() => Promise<void>) | null>(null);

  useEffect(() => {
    let cancelled = false;
    let latestRead = 0;

    async function refresh() {
      latestRead += 1;
      const read = latestRead;

      try {
        const readiness = await readTrackingReadiness();

        if (!cancelled && read === latestRead) {
          setState({ status: "ready", readiness });
        }
      } catch {
        if (!cancelled && read === latestRead) {
          setState({ status: "failed" });
        }
      }
    }

    refreshRef.current = refresh;
    void refresh();

    const subscription = AppState.addEventListener("change", (appState) => {
      if (appState === "active") {
        void refresh();
      }
    });

    return () => {
      cancelled = true;
      subscription.remove();
    };
  }, []);

  return {
    state,
    refresh: async () => {
      await refreshRef.current?.();
    },
  };
}

/**
 * Asks for location "Always": the in-app prompt first, then background access,
 * which Android grants on its settings page. A permission the system will no
 * longer prompt for sends the driver to Settings instead.
 */
export async function requestAlwaysLocation() {
  const foreground = await Location.requestForegroundPermissionsAsync();

  if (!foreground.granted) {
    if (!foreground.canAskAgain) {
      await openAppSettings();
    }

    return;
  }

  const background = await Location.requestBackgroundPermissionsAsync();

  if (!(background.granted || background.canAskAgain)) {
    await openAppSettings();
  }
}

export async function openAppSettings() {
  try {
    await Linking.openSettings();
  } catch {
    Toast.show({ type: "error", text1: "Couldn’t open Settings" });
  }
}

/** Android's per-app battery screen, or the app's settings where it is missing. */
export async function openBatterySettings() {
  try {
    await Linking.sendIntent(
      "android.settings.IGNORE_BATTERY_OPTIMIZATION_SETTINGS"
    );
  } catch {
    await openAppSettings();
  }
}
