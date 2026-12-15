const DAY_MS = 24 * 60 * 60 * 1000;

/** How long a link keeps working after its delivery completes or is cancelled. */
export const TRACKING_LINK_RETENTION_AFTER_TERMINAL_MS = 7 * DAY_MS;

type DeliveryTerminalState = {
  completedAt: Date | null;
  cancelledAt: Date | null;
};

/**
 * Whether links to this delivery may still be used. Open deliveries always
 * qualify; finished ones qualify for a fixed window after they ended. Derived
 * from the delivery so a link can never outlive or undercut its lifecycle.
 */
export function isWithinTrackingLinkWindow(
  delivery: DeliveryTerminalState,
  now: Date
) {
  const endedAt = delivery.completedAt ?? delivery.cancelledAt;

  if (endedAt === null) {
    return true;
  }

  return (
    now.getTime() <
    endedAt.getTime() + TRACKING_LINK_RETENTION_AFTER_TERMINAL_MS
  );
}
