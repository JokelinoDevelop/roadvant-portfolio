import { DEFAULT_ARRIVAL_RADIUS_METERS } from "@roadvant/shared/geofence";

/** Thresholds of the geofence engine (`deliveries/geofencing`), approved 2026-11-17. */
export const GEOFENCE_THRESHOLDS = {
  /** A circle this size covers a typical yard and dock without reaching neighbors. */
  defaultRadiusMeters: DEFAULT_ARRIVAL_RADIUS_METERS,
  /** Staying inside this long is an arrival; shorter is a truck passing by. */
  arrivalDwellMs: 3 * 60_000,
  /** Company zones notify sooner: a minute inside is a visit. */
  zoneDwellMs: 60_000,
  /** A circle's exit boundary is this multiple of its radius, so jitter at the edge does not exit. */
  circleExitFactor: 1.5,
  /** An outline's exit boundary is the outline grown by this much, for the same reason. */
  outlineExitMarginMeters: 75,
  /** Being outside the exit boundary this long confirms the exit... */
  exitConfirmationMs: 2 * 60_000,
  /** ...as do this many accepted points outside it, whichever comes first. */
  exitConfirmationPoints: 2,
  /** About a large distribution center with its yard (1 km x 2 km); larger is not one facility. */
  maxOutlineAreaSquareMeters: 2_000_000,
  /** An outline must contain the place's address or lie this close to it (geocoding is approximate). */
  maxOutlineDistanceMeters: 1000,
  /** An arrival tap is checked against the truck's position this recent... */
  arrivalTapPositionMaxAgeMs: 5 * 60_000,
  /** ...and is far when farther from the arrival area than this multiple of its radius... */
  arrivalTapFarRadiusFactor: 3,
  /** ...or than this, whichever is larger (geocoding and GPS are approximate). */
  arrivalTapFarMinMeters: 1000,
  /** Farther than this from the leg's route is off route (detours for fuel or closures stay inside)... */
  offRouteCorridorMeters: 8000,
  /** ...for at least this long before it is shown. */
  offRouteMinMs: 10 * 60_000,
  /**
   * Stopped away from every stop and company zone this long is shown as
   * "Stopped N min"; shorter halts (fuel, traffic, a quick break) are noise.
   * Information only: legally required breaks and rests are normal.
   */
  stoppedEnRouteMinMs: 20 * 60_000,
  /** Fixes reporting a worse accuracy are too vague to place a truck inside a fence. */
  maxAccuracyMeters: 100,
  /**
   * A missing point sequence holds evaluation back this long after a later
   * point arrived, so an upload that is still in flight is evaluated in order.
   * After it the gap is treated as a point the phone never sent.
   */
  sequenceGapGraceMs: 5 * 60_000,
} as const;
