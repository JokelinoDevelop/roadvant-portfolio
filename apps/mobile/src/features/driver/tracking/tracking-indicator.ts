import type { LocalTrackingSession } from "./storage/tracking-store-schema";
import { trackingSessionStatus } from "./tracking-session-status";

/** Matches the broker map's path break: a longer silence is a recording gap. */
export const TRACKING_GAP_MS = 3 * 60_000;

export type TrackingIndicator = {
  tone: "live" | "warning" | "neutral";
  label: string;
  /** Longer guidance shown when the driver taps the status. */
  explanation?: string;
};

type TrackingIndicatorInput = {
  /** This account's latest local session for the delivery, resolved or not. */
  localSession: LocalTrackingSession | null;
  pendingPoints: number;
  /** Whether the server reports an open session for this assignment. */
  serverSessionOpen: boolean;
  /** The delivery is started and still active, so recording is expected. */
  deliveryInProgress: boolean;
  now: number;
};

const notRecording: TrackingIndicator = {
  tone: "neutral",
  label: "Not recording",
  explanation:
    "Recording is paused. Tap Resume to record your route again; the broker sees a gap while it is off.",
};

/**
 * The driver-facing recording status. Local SQLite is the authority for this
 * phone; an open server session without local work means another installation
 * still holds it (an old phone that cannot be stopped from here).
 */
export function trackingIndicator({
  localSession,
  pendingPoints,
  serverSessionOpen,
  deliveryInProgress,
  now,
}: TrackingIndicatorInput): TrackingIndicator | null {
  if (!localSession) {
    if (serverSessionOpen) {
      return {
        tone: "warning",
        label: "Recording on another phone",
        explanation:
          "Another phone still holds this delivery's recording. If it is offline it cannot be stopped from here; it stops once it reconnects, or when the delivery is completed or cancelled.",
      };
    }

    return deliveryInProgress ? notRecording : null;
  }

  const status = trackingSessionStatus(localSession);

  if (status === "starting") {
    return { tone: "neutral", label: "Starting…" };
  }

  if (status === "stop_pending") {
    return { tone: "warning", label: "Stopped · still sending" };
  }

  if (status === "closed") {
    return deliveryInProgress ? closedIndicator(localSession) : null;
  }

  if (localSession.warning) {
    return { tone: "warning", label: "Location gap · interrupted" };
  }

  const lastHeard = localSession.lastCapturedAt ?? localSession.clientStartedAt;

  if (now - lastHeard > TRACKING_GAP_MS) {
    return { tone: "warning", label: "Location gap · no GPS fix" };
  }

  return {
    tone: "live",
    label:
      pendingPoints > 0
        ? `Sharing location · ${pendingPoints} to send`
        : "Sharing location",
  };
}

/** Why the last session on this phone ended, when it was not the driver's own choice. */
function closedIndicator(session: LocalTrackingSession): TrackingIndicator {
  if (session.stopReason === "permission_loss") {
    return {
      tone: "warning",
      label: "Stopped · location permission",
      explanation:
        "Recording stopped because background location permission was turned off. Allow location all the time in Settings, then tap Resume.",
    };
  }

  if (session.stopReason === "collection_failure") {
    return {
      tone: "warning",
      label: "Stopped · recording interrupted",
      explanation:
        "Recording was interrupted on this phone (the app was closed or could not save locations) and could not restart. Tap Resume to record again; the broker sees a gap.",
    };
  }

  if (session.warning === "stop_refused" || session.rejectedPoints > 0) {
    return {
      tone: "warning",
      label: "Not recording · some data refused",
      explanation:
        "The server did not accept part of the last recording, for example because the phone's clock changed. The rest was saved. Tap Resume to record again.",
    };
  }

  return notRecording;
}
