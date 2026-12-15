import type {
  ClosedVisit,
  OpenVisit,
  VisitEvaluation,
} from "./geofence-evaluator";

/**
 * Merging a replay (a late upload re-evaluated over a window of points
 * already evaluated) into the stored visits, under the rule that late data
 * never retracts: a closed visit is immutable, an open visit may have its
 * times corrected, and a visit the first pass missed is added.
 */

export type StoredVisit = OpenVisit & { id: string; exitedAt: Date | null };

export type VisitCorrection = {
  id: string;
  enteredAt: Date;
  confirmedAt: Date | null;
  lastInsideAt: Date;
  exitPendingSince: Date | null;
  exitPendingPoints: number;
};

export type ReplayMerge = {
  corrections: VisitCorrection[];
  missedOpen: OpenVisit[];
  missedClosed: ClosedVisit[];
};

function endOf(visit: OpenVisit | ClosedVisit | StoredVisit) {
  return "exitedAt" in visit && visit.exitedAt
    ? visit.exitedAt.getTime()
    : Infinity;
}

function overlaps(
  replayed: OpenVisit | ClosedVisit,
  stored: StoredVisit
): boolean {
  return (
    replayed.placeId === stored.placeId &&
    replayed.enteredAt.getTime() <= endOf(stored) &&
    stored.enteredAt.getTime() <= endOf(replayed)
  );
}

function earliest(left: Date | null, right: Date | null) {
  if (!(left && right)) {
    return left ?? right;
  }

  return left <= right ? left : right;
}

/** The open visit with what the replay saw folded in. */
function corrected(
  stored: VisitCorrection,
  replayed: OpenVisit | ClosedVisit
): VisitCorrection {
  const sawLaterInside = replayed.lastInsideAt > stored.lastInsideAt;

  return {
    id: stored.id,
    enteredAt:
      earliest(stored.enteredAt, replayed.enteredAt) ?? stored.enteredAt,
    confirmedAt: earliest(stored.confirmedAt, replayed.confirmedAt),
    lastInsideAt: sawLaterInside ? replayed.lastInsideAt : stored.lastInsideAt,
    // Outside points counted before a newly seen inside point no longer count.
    exitPendingSince: sawLaterInside ? null : stored.exitPendingSince,
    exitPendingPoints: sawLaterInside ? 0 : stored.exitPendingPoints,
  };
}

function changed(before: StoredVisit, after: VisitCorrection) {
  return (
    before.enteredAt.getTime() !== after.enteredAt.getTime() ||
    before.confirmedAt?.getTime() !== after.confirmedAt?.getTime() ||
    before.lastInsideAt.getTime() !== after.lastInsideAt.getTime() ||
    before.exitPendingPoints !== after.exitPendingPoints
  );
}

/**
 * Folds `replay` into `stored` (the session's visits overlapping the replay
 * window). Discarded replay visits are ignored: a drive-by is no fact.
 */
export function mergeReplay(
  stored: readonly StoredVisit[],
  replay: VisitEvaluation
): ReplayMerge {
  const corrections = new Map<string, VisitCorrection>();
  const missedOpen: OpenVisit[] = [];
  const missedClosed: ClosedVisit[] = [];

  for (const replayed of [...replay.closed, ...replay.open]) {
    const match = stored.find((visit) => overlaps(replayed, visit));

    if (!match) {
      if ("exitedAt" in replayed) {
        missedClosed.push(replayed);
      } else {
        missedOpen.push(replayed);
      }

      continue;
    }

    if (match.exitedAt !== null) {
      continue;
    }

    corrections.set(
      match.id,
      corrected(corrections.get(match.id) ?? match, replayed)
    );
  }

  return {
    corrections: [...corrections.values()].filter((correction) => {
      const before = stored.find((visit) => visit.id === correction.id);

      return before !== undefined && changed(before, correction);
    }),
    missedOpen,
    missedClosed,
  };
}
