/** Thresholds for Needs attention (approved 2026-11-10). */
export const ATTENTION_THRESHOLDS = {
  /** An awaiting delivery needs a driver once its first pickup is this close. */
  noDriverLeadMs: 24 * 60 * 60_000,
  /**
   * An open tracking session silent this long has lost its location; an ETA
   * routed from a point this old is no longer trusted.
   */
  locationQuietMs: 15 * 60_000,
  /** A projected arrival must pass the window's end by this much to be late. */
  runningLateGraceMs: 10 * 60_000,
  /**
   * An ETA this close to the next stop tells the organization (and opted-in
   * shippers) the truck is approaching: long enough to get a dock ready.
   */
  approachingStopMs: 30 * 60_000,
  /**
   * Missing proof of delivery is flagged for loads completed this recently.
   * Carriers invoice within weeks; older history is no longer actionable here,
   * and the rule must not flood the view with loads completed before POD.
   */
  missingProofWindowMs: 30 * 24 * 60 * 60_000,
} as const;
