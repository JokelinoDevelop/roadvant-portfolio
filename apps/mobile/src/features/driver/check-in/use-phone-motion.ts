import * as Location from "expo-location";
import { useEffect, useState } from "react";

import { logger } from "@/lib/logger";

import { useNow } from "../appointments/use-now";
import { MAX_SILENT_MS, phoneMotion } from "./phone-motion";
import type { MotionFix, PhoneMotion } from "./phone-motion";

/** Fixes this often (Android) are enough to see a truck stop within a few seconds. */
const WATCH_INTERVAL_MS = 5000;

/** The verdict is re-read this often, since a parked iPhone sends no new fix. */
const MOTION_REFRESH_MS = 5000;

/**
 * Whether the phone is stationary, watched only while `enabled` (a check-in
 * waits and its screen is showing). Without foreground location permission,
 * or before the first fix, it is unknown. Never asks for permission: the
 * driver granted it to share their location, or the gate stays unknown.
 */
export function usePhoneMotion(enabled: boolean): PhoneMotion {
  const [fixes, setFixes] = useState<MotionFix[]>([]);

  useEffect(() => {
    if (!enabled) {
      return;
    }

    let subscription: Location.LocationSubscription | null = null;
    let cancelled = false;

    async function watch() {
      const permission = await Location.getForegroundPermissionsAsync();

      if (cancelled || permission.status !== "granted") {
        return;
      }

      // Fixes from an earlier watch are too old to judge by.
      setFixes([]);

      const started = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.Balanced,
          timeInterval: WATCH_INTERVAL_MS,
          distanceInterval: 0,
        },
        ({ timestamp, coords }) =>
          setFixes((current) =>
            [
              ...current,
              {
                timestamp,
                latitude: coords.latitude,
                longitude: coords.longitude,
                speed: coords.speed,
              },
            ].filter((fix) => fix.timestamp >= timestamp - MAX_SILENT_MS)
          )
      );

      if (cancelled) {
        started.remove();
      } else {
        subscription = started;
      }
    }

    void watchSafely();

    async function watchSafely() {
      try {
        await watch();
      } catch (error) {
        // The gate stays unknown; the driver can still say they are stopped.
        logger.warn(
          "Could not watch the phone's position for a check-in",
          error
        );
      }
    }

    return () => {
      cancelled = true;
      subscription?.remove();
    };
  }, [enabled]);

  const now = useNow(MOTION_REFRESH_MS);

  return enabled ? phoneMotion(fixes, now.getTime()) : "unknown";
}
