/**
 * How the candidates list orders drivers for a pickup, as pure functions.
 * Distances come from PostGIS and drive times from `estimated-drive.ts` or
 * the routing provider; this file judges them against the pickup window and
 * orders them.
 */

import { ROSTER_DRIVER_AVAILABILITIES } from "../dto/roster-driver-availability.dto";
import type { RosterDriverAvailabilityStatus } from "../dto/roster-driver-availability.dto";

/** Arriving within this much of the window's end is cutting it close. */
export const TIGHT_ARRIVAL_MS = 30 * 60_000;

/** - `makes_it`: arrives before the last half hour of the window. - `tight`: arrives in it. - `late`: after the window. - `unknown`: no origin, free-at time or window to judge by. */
export const CANDIDATE_FEASIBILITIES = [
  "makes_it",
  "tight",
  "late",
  "unknown",
] as const;

export type CandidateFeasibility = (typeof CANDIDATE_FEASIBILITIES)[number];

export type PickupWindow = { start: Date | null; end: Date | null };

/**
 * Whether a driver free at `availableAt` and `driveSeconds` away reaches the
 * pickup by the end of its window, as lateness is judged everywhere else.
 * Without an end there is no deadline, so the verdict is unknown; arriving
 * early counts as making it.
 */
export function feasibilityFor(
  availableAt: Date | null,
  driveSeconds: number | null,
  window: PickupWindow
): CandidateFeasibility {
  const deadline = window.end;

  if (availableAt === null || driveSeconds === null || deadline === null) {
    return "unknown";
  }

  const arrivesAt = availableAt.getTime() + driveSeconds * 1000;

  if (arrivesAt > deadline.getTime()) {
    return "late";
  }

  return arrivesAt > deadline.getTime() - TIGHT_ARRIVAL_MS
    ? "tight"
    : "makes_it";
}

type RankableCandidate = {
  name: string;
  driveSeconds: number | null;
  feasibility: CandidateFeasibility;
  availability: { status: RosterDriverAvailabilityStatus };
};

/**
 * Drivers who make it first, then tight, late and unknown; within each the
 * free ones before those already offered or running a load, then by drive
 * time (unknown distance last), then by name, so equal drivers keep a stable
 * order.
 */
export function rankCandidates<Candidate extends RankableCandidate>(
  candidates: readonly Candidate[]
): Candidate[] {
  return candidates.toSorted(
    (left, right) =>
      CANDIDATE_FEASIBILITIES.indexOf(left.feasibility) -
        CANDIDATE_FEASIBILITIES.indexOf(right.feasibility) ||
      ROSTER_DRIVER_AVAILABILITIES.indexOf(left.availability.status) -
        ROSTER_DRIVER_AVAILABILITIES.indexOf(right.availability.status) ||
      compareDriveSeconds(left.driveSeconds, right.driveSeconds) ||
      left.name.localeCompare(right.name)
  );
}

function compareDriveSeconds(left: number | null, right: number | null) {
  if (left === null || right === null) {
    return Number(left === null) - Number(right === null);
  }

  return left - right;
}
