import type { LocalTrackingSession } from "./storage/tracking-store-schema";

/**
 * Lifecycle of a locally retained session, derived from its stored facts:
 * - `starting`: identity persisted; the server or native registration is not yet confirmed.
 * - `recording`: native registration confirmed; callbacks are saved.
 * - `stop_pending`: local stop boundary committed; the server has not acknowledged it.
 * - `closed`: the server acknowledged the stop; the device can start again.
 */
export type TrackingSessionStatus =
  | "starting"
  | "recording"
  | "stop_pending"
  | "closed";

export function trackingSessionStatus(
  session: LocalTrackingSession
): TrackingSessionStatus {
  if (session.stopAcknowledged) {
    return "closed";
  }

  if (session.stoppedAt !== null) {
    return "stop_pending";
  }

  return session.collecting ? "recording" : "starting";
}
