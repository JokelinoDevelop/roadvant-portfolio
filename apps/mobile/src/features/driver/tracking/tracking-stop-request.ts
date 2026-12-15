import { DriverTracking } from "@roadvant/api-client";

import type { LocalTrackingSession } from "./storage/tracking-store-schema";
import { withRequestTimeout } from "./tracking-request-timeout";
import { TrackingStateError } from "./tracking.exceptions";

/** The committed local stop boundary that a stop command carries. */
export function requireStopBoundary(session: LocalTrackingSession) {
  const { stoppedAt, stopCommandId, stopReason } = session;

  if (
    stoppedAt === null ||
    stopCommandId === null ||
    stopReason === null ||
    stopReason === "remote_closure"
  ) {
    throw new TrackingStateError(
      "A stop command requires a durable local boundary."
    );
  }

  return { stoppedAt, stopCommandId, stopReason };
}

/**
 * Sends the session's durable stop command. The command UUID makes retries
 * replay the original outcome, so callers may resend after uncertain failures.
 */
export async function sendStopCommand(session: LocalTrackingSession) {
  const boundary = requireStopBoundary(session);

  await withRequestTimeout((signal) =>
    DriverTracking.stop({
      path: { sessionId: session.id },
      body: {
        commandId: boundary.stopCommandId,
        installationId: session.installationId,
        clientStoppedAt: new Date(boundary.stoppedAt).toISOString(),
        reason: boundary.stopReason,
      },
      signal,
      throwOnError: true,
    })
  );
}

/**
 * Closes the driver's own server session at server time (`device_recovery`).
 * Used only after the server permanently refused this phone's local stop, so a
 * refused stop can never hold the server slot forever. Recovery commands are
 * safe to repeat: closing an already closed session keeps its earlier cutoff.
 */
export async function sendRecoveryStop(
  session: LocalTrackingSession,
  commandId: string
) {
  await withRequestTimeout((signal) =>
    DriverTracking.stop({
      path: { sessionId: session.id },
      body: {
        commandId,
        installationId: session.installationId,
        reason: "device_recovery",
      },
      signal,
      throwOnError: true,
    })
  );
}
