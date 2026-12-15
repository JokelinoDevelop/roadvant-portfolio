/** Thresholds for silent location wake-ups, approved with the check-call plan (2026-11-17). */
export const TRACKING_WAKE_THRESHOLDS = {
  /**
   * A recording phone reports about once a minute; this long without a point
   * means collection stalled or the app was suspended, so the phone is woken
   * before the session counts as lost (`locationQuietMs`, 15 minutes).
   */
  wakeAfterQuietMs: 8 * 60_000,
  /** At most one wake per session in this long: iOS throttles silent pushes sent more often. */
  wakeIntervalMs: 15 * 60_000,
} as const;
