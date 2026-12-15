/** Matches the API's `expiring_soon` window. */
export const EXPIRING_SOON_MS = 24 * 60 * 60_000;

/**
 * "Expires in 4h" (or "45m" in the final hour) once an offer is within a day
 * of expiring, "Expired" once it has lapsed; null when it never expires or is
 * further out.
 */
export function requestExpiryLabel(expiresAt: string | null, now: Date) {
  if (!expiresAt) {
    return null;
  }

  const remainingMs = Date.parse(expiresAt) - now.getTime();

  if (remainingMs <= 0) {
    return "Expired";
  }

  if (remainingMs > EXPIRING_SOON_MS) {
    return null;
  }

  const minutes = Math.ceil(remainingMs / 60_000);

  return minutes < 60
    ? `Expires in ${minutes}m`
    : `Expires in ${Math.floor(minutes / 60)}h`;
}

/** Under this, an expiring offer turns from amber to red. */
const URGENT_MS = 15 * 60_000;
const HOUR_MS = 60 * 60_000;

export type RequestExpiryTone = "warning" | "danger" | "neutral";

/**
 * How loudly the expiry pill speaks: neutral once lapsed, red in the final 15
 * minutes, amber otherwise. Null when no pill shows (see `requestExpiryLabel`).
 */
export function requestExpiryTone(
  expiresAt: string | null,
  now: Date
): RequestExpiryTone | null {
  if (!expiresAt || requestExpiryLabel(expiresAt, now) === null) {
    return null;
  }

  const remainingMs = Date.parse(expiresAt) - now.getTime();

  if (remainingMs <= 0) {
    return "neutral";
  }

  return remainingMs < URGENT_MS ? "danger" : "warning";
}

/** Pending offers lapsing within the next hour, for the Requests header. */
export function countExpiringWithinHour(
  requests: { expiresAt: string | null }[],
  now: Date
) {
  return requests.filter(({ expiresAt }) => {
    if (!expiresAt) {
      return false;
    }

    const remaining = Date.parse(expiresAt) - now.getTime();

    return remaining > 0 && remaining <= HOUR_MS;
  }).length;
}
