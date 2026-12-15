import { haversineMeters } from "@roadvant/shared/geo-distance";

/** Faster than this is a truck being driven. */
export const STATIONARY_SPEED_MPS = 2;

/** Moving less than this over the window, with no fast fix, is stopped. */
export const STATIONARY_DISTANCE_METERS = 30;

/** The window the rules look back over. */
export const MOTION_WINDOW_MS = 60_000;

/**
 * The phone must have held its place this long before it counts as
 * stationary: a red light or a brief halt in traffic is shorter.
 */
export const STATIONARY_HOLD_MS = 50_000;

/**
 * A watched phone that moves reports it (iOS sends updates on movement, not
 * on a timer), so no fix for a while means it has not moved; after this long
 * without one the position is too old to judge by.
 */
export const MAX_SILENT_MS = 5 * 60_000;

/** One position fix as the phone reports it; speed is null when unknown. */
export type MotionFix = {
  timestamp: number;
  latitude: number;
  longitude: number;
  speed: number | null;
};

export type PhoneMotion = "stationary" | "moving" | "unknown";

/**
 * Whether the phone is stationary at `nowMs`, from its recent fixes (oldest
 * first). A fast newest fix is moving at once. Stationary needs the phone to
 * have held its place for 50 seconds up to now: no fast fix in the last
 * minute and every position since within 30 m of where it was. The position
 * held when the window began counts from then, since a phone that does not
 * move sends no new fix. A reported speed of 0 alone never decides (Android
 * reports 0 for fixes without one). Too little to go on is unknown.
 */
export function phoneMotion(
  fixes: readonly MotionFix[],
  nowMs: number
): PhoneMotion {
  const latest = fixes.at(-1);

  if (!latest || nowMs - latest.timestamp > MAX_SILENT_MS) {
    return "unknown";
  }

  if (isFast(latest)) {
    return "moving";
  }

  const windowStart = nowMs - MOTION_WINDOW_MS;
  const inside = fixes.filter((fix) => fix.timestamp >= windowStart);
  const heldAtStart = fixes.findLast((fix) => fix.timestamp < windowStart);
  const considered = heldAtStart ? [heldAtStart, ...inside] : inside;
  const [anchor] = considered;

  if (!anchor) {
    return "unknown";
  }

  const heldSince = heldAtStart ? windowStart : anchor.timestamp;

  if (nowMs - heldSince < STATIONARY_HOLD_MS) {
    return "unknown";
  }

  const strayed = considered.some(
    (fix) => haversineMeters(anchor, fix) >= STATIONARY_DISTANCE_METERS
  );

  return inside.some(isFast) || strayed ? "moving" : "stationary";
}

function isFast(fix: MotionFix) {
  return fix.speed !== null && fix.speed >= STATIONARY_SPEED_MPS;
}
