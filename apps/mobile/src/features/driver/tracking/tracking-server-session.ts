import { ApiError, DriverTracking } from "@roadvant/api-client";

import type { LocalTrackingSession } from "./storage/tracking-store-schema";
import { withRequestTimeout } from "./tracking-request-timeout";

/**
 * A start request may still commit on the server well after the phone gave up
 * on it (a stalled connection, a slow transaction retry). Until a start is this
 * old, a 404 is not trusted to mean "never committed".
 */
export const START_COMMIT_GRACE_MS = 10 * 60_000;

/** What the server currently knows about one of this driver's sessions. */
export type ServerSessionState =
  | { kind: "missing" }
  | { kind: "open"; serverStartedAt: number }
  | { kind: "ended"; serverStartedAt: number; endedAt: number };

/**
 * Reads a session's server state through the generated `get` operation. A 404 is
 * a definite answer; any other failure (offline, timeout, 5xx) rejects so the
 * caller leaves local state untouched and retries later.
 */
export async function fetchServerSession(
  sessionId: string
): Promise<ServerSessionState> {
  try {
    const { data } = await withRequestTimeout((signal) =>
      DriverTracking.get({ path: { sessionId }, signal, throwOnError: true })
    );

    const serverStartedAt = Date.parse(data.serverStartedAt);

    return data.endedAt === null
      ? { kind: "open", serverStartedAt }
      : { kind: "ended", serverStartedAt, endedAt: Date.parse(data.endedAt) };
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      return { kind: "missing" };
    }

    throw error;
  }
}

/** Whether a 404 for this session can be trusted to mean the start never committed. */
export function isSafelyUncommitted(
  session: LocalTrackingSession,
  now: number
) {
  return (
    session.serverStartedAt === null &&
    now - session.clientStartedAt >= START_COMMIT_GRACE_MS
  );
}

// Answers that will never change on retry. 401/403 are excluded: authentication
// can come back, and the work stays queued for the original account.
const PERMANENT_REFUSAL_STATUSES = new Set([400, 404, 409, 422]);

/** A refusal the server will repeat for the same request, as opposed to a transient failure. */
export function isPermanentRefusal(error: unknown): error is ApiError {
  return (
    error instanceof ApiError && PERMANENT_REFUSAL_STATUSES.has(error.status)
  );
}
