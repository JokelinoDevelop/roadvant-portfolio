import type { DeliveryTrackingSession } from "@/core/database/schemas";

import { TrackingStopOutsideTimeBoundsException } from "./tracking.exceptions";

// A fixed start offset translates device timestamps to the server timeline.
// Never recompute the offset at upload: offline data has no age limit.
// Before-start samples are invalid (zero tolerance). Permit up to 2 minutes of
// positive drift against receipt time; closure cutoffs have zero tolerance.
// A future local stop within that allowance is capped at server receipt time.
// Device wall-clock changes outside these bounds require explicit recovery.
export const TRACKING_FUTURE_TOLERANCE_MS = 120_000;

export function normalizeTrackingTime(
  session: Pick<DeliveryTrackingSession, "serverStartedAt" | "clientStartedAt">,
  clientTime: string | Date
) {
  return new Date(
    new Date(clientTime).getTime() -
      session.clientStartedAt.getTime() +
      session.serverStartedAt.getTime()
  );
}

export function trackingCutoff(
  session: Pick<
    DeliveryTrackingSession,
    "serverStartedAt" | "clientStartedAt" | "clientStoppedAt" | "endedAt"
  >
) {
  const local = session.clientStoppedAt
    ? normalizeTrackingTime(session, session.clientStoppedAt).getTime()
    : Infinity;

  return Math.min(local, session.endedAt?.getTime() ?? Infinity);
}

export function trackingTimeRejection(
  session: DeliveryTrackingSession,
  capturedAt: Date,
  receivedAt: Date
) {
  if (capturedAt.getTime() < session.serverStartedAt.getTime()) {
    return "before_start" as const;
  }

  if (capturedAt.getTime() > trackingCutoff(session)) {
    return "after_cutoff" as const;
  }

  if (
    capturedAt.getTime() >
    receivedAt.getTime() + TRACKING_FUTURE_TOLERANCE_MS
  ) {
    return "future_point" as const;
  }

  return null;
}

export function normalizeTrackingStop(
  session: DeliveryTrackingSession,
  clientTime: string,
  receivedAt: Date
) {
  const normalized = normalizeTrackingTime(session, clientTime);

  if (
    normalized.getTime() < session.serverStartedAt.getTime() ||
    normalized.getTime() > receivedAt.getTime() + TRACKING_FUTURE_TOLERANCE_MS
  ) {
    throw new TrackingStopOutsideTimeBoundsException();
  }

  return new Date(Math.min(normalized.getTime(), receivedAt.getTime()));
}
