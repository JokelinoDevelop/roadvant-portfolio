import { offsetByHours } from "@/common/utils/date";
import type {
  DeliveryStop,
  DeliveryTrackingSessionInsert,
} from "@/core/database/schemas";

import type { SeedTenant } from "./seeded-graph";
import { stopPosition } from "./tracking-trails";
import type { TrailKeyframe } from "./tracking-trails";

type EndReason = NonNullable<DeliveryTrackingSessionInsert["endReason"]>;

export type SessionWindow =
  /** From half an hour before the first stop until the load was completed. */
  | { kind: "trip" }
  | {
      kind: "explicit";
      startHours: number;
      /** Omitted leaves the session open, with its last fix this long ago. */
      endHours?: number;
      lastFixMinutesAgo?: number;
    };

export type SessionSpec = {
  tenant: SeedTenant;
  loadNumber: string;
  window: SessionWindow;
  endReason?: EndReason;
  intervalMinutes: number;
  /** Replaces the path implied by the stop taps. */
  keyframes?: (stops: DeliveryStop[], now: Date) => TrailKeyframe[];
  /** Store a routed estimate to the next stop from the last fix. */
  withRemainingRoute?: boolean;
  /** Flag that the driver dwelt at the first stop without tapping arrival. */
  withUnmarkedVisit?: boolean;
  /** The truck left its leg's route this many minutes before the last fix. */
  offRouteMinutes?: number;
  /** The truck has been stopped at its last fix this many minutes, away from its stops. */
  stoppedMinutes?: number;
};

/**
 * Lucas picked up four hours ago and has been parked at a truck stop halfway
 * to the receiver for the last 45 minutes; his phone keeps reporting.
 */
function parkedEnRouteKeyframes(stops: DeliveryStop[], now: Date) {
  const [pickup, dropoff] = stops;

  if (!(pickup && dropoff)) {
    throw new Error("Parked trail needs a pickup and a drop-off");
  }

  const atPickup = stopPosition(pickup);
  const atDropoff = stopPosition(dropoff);

  const halfway = {
    latitude: (atPickup.latitude + atDropoff.latitude) / 2,
    longitude: (atPickup.longitude + atDropoff.longitude) / 2,
  };

  return [
    { at: offsetByHours(now, -4.2), ...atPickup },
    { at: offsetByHours(now, -3.6), ...atPickup },
    { at: offsetByHours(now, -0.75), ...halfway },
    { at: now, ...halfway },
  ];
}

/**
 * Maya waited at her pickup for an hour and a half without tapping arrival,
 * then drove on; her phone went quiet 40 minutes ago.
 */
function untappedPickupKeyframes(stops: DeliveryStop[], now: Date) {
  const [pickup, dropoff] = stops;

  if (!pickup || !dropoff?.appointmentStart) {
    throw new Error(
      "Untapped pickup trail needs a pickup and a booked drop-off"
    );
  }

  const atPickup = stopPosition(pickup);

  return [
    {
      at: offsetByHours(now, -4),
      latitude: atPickup.latitude - 0.2,
      longitude: atPickup.longitude - 0.2,
    },
    { at: offsetByHours(now, -3.5), ...atPickup },
    { at: offsetByHours(now, -2), ...atPickup },
    { at: dropoff.appointmentStart, ...stopPosition(dropoff) },
  ];
}

export const SESSION_SPECS: SessionSpec[] = [
  {
    tenant: "primary",
    loadNumber: "CRF-10484",
    window: { kind: "explicit", startHours: -4.4, lastFixMinutesAgo: 1 },
    intervalMinutes: 5,
    withRemainingRoute: true,
    offRouteMinutes: 25,
  },
  {
    tenant: "primary",
    loadNumber: "CRF-10542",
    window: { kind: "explicit", startHours: -4, lastFixMinutesAgo: 40 },
    intervalMinutes: 5,
    keyframes: untappedPickupKeyframes,
    withUnmarkedVisit: true,
  },
  {
    tenant: "primary",
    loadNumber: "CRF-10552",
    window: { kind: "explicit", startHours: -4.2, lastFixMinutesAgo: 1 },
    intervalMinutes: 5,
    keyframes: parkedEnRouteKeyframes,
    withRemainingRoute: true,
    stoppedMinutes: 45,
  },
  // Location permission was revoked mid-trip; the driver restarted two hours later.
  {
    tenant: "primary",
    loadNumber: "CRF-10485",
    window: { kind: "explicit", startHours: -27.75, endHours: -18.5 },
    endReason: "permission_loss",
    intervalMinutes: 10,
  },
  {
    tenant: "primary",
    loadNumber: "CRF-10485",
    window: { kind: "explicit", startHours: -16.5, endHours: -4.5 },
    endReason: "completed",
    intervalMinutes: 10,
  },
  ...(["CRF-10302", "CRF-10303", "CRF-10304"] as const).map(
    (loadNumber): SessionSpec => ({
      tenant: "primary",
      loadNumber,
      window: { kind: "trip" },
      endReason: "completed",
      intervalMinutes: 15,
    })
  ),
  {
    tenant: "secondary",
    loadNumber: "BLR-20301",
    window: { kind: "trip" },
    endReason: "completed",
    intervalMinutes: 15,
  },
  // Maya stopped tracking herself before reaching the receiver.
  {
    tenant: "primary",
    loadNumber: "CRF-10543",
    window: { kind: "explicit", startHours: -48.5, endHours: -36 },
    endReason: "driver_stop",
    intervalMinutes: 15,
  },
];
