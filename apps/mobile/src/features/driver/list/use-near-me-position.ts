import * as Location from "expo-location";
import { useState } from "react";

import { useLocationDisclosure } from "../tracking/use-location-disclosure";

export type DriverPosition = { latitude: number; longitude: number };

/**
 * - `idle`: not requested yet.
 * - `locating`: permission or a fix is pending.
 * - `ready`: a position for the "Near me" filter.
 * - `denied`: the driver refused; `canAskAgain` is false once only Settings can change it.
 * - `unavailable`: permission granted but no fix (location services off, no signal).
 */
export type NearMeState =
  | { status: "idle" }
  | { status: "locating" }
  | { status: "ready"; position: DriverPosition }
  | { status: "denied"; canAskAgain: boolean }
  | { status: "unavailable" };

// A recent fix is good enough for a 100-mile radius and avoids waiting for GPS.
const LAST_KNOWN_MAX_AGE_MS = 10 * 60_000;

// About a kilometre: enough for a 100-mile radius, and stable cache keys.
function rounded(value: number) {
  return Math.round(value * 100) / 100;
}

/**
 * Foreground-only location for the "Near me" request filter, requested when
 * the driver taps the chip, after the location disclosure. Never asks for
 * background permission and never tracks continuously: one fix per request.
 */
export function useNearMePosition() {
  const [state, setState] = useState<NearMeState>({ status: "idle" });
  const afterLocationDisclosure = useLocationDisclosure();

  async function locate() {
    setState({ status: "locating" });

    await afterLocationDisclosure({
      access: "foreground",
      proceed: readRoundedPosition,
      onDecline: () => setState({ status: "idle" }),
    });
  }

  async function readRoundedPosition() {
    try {
      const permission = await Location.requestForegroundPermissionsAsync();

      if (permission.status !== "granted") {
        setState({ status: "denied", canAskAgain: permission.canAskAgain });

        return;
      }

      const fix =
        (await Location.getLastKnownPositionAsync({
          maxAge: LAST_KNOWN_MAX_AGE_MS,
        })) ??
        (await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        }));

      setState({
        status: "ready",
        position: {
          latitude: rounded(fix.coords.latitude),
          longitude: rounded(fix.coords.longitude),
        },
      });
    } catch {
      // Location services off, or no fix could be obtained.
      setState({ status: "unavailable" });
    }
  }

  return { state, locate };
}
