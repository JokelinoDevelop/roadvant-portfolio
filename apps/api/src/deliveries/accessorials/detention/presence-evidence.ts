/** Recorded and detected dwell differing by more than this is flagged for review. */
export const PRESENCE_DISAGREEMENT_MINUTES = 30;

export type PresenceVisit = {
  id: string;
  enteredAt: Date;
  /** Null while the truck is still there. */
  exitedAt: Date | null;
  lastInsideAt: Date;
};

export type PresenceEvidence = {
  visitId: string;
  enteredAt: Date;
  exitedAt: Date | null;
  dwellMinutes: number;
  /** The visit's dwell differs from the recorded one by more than the threshold. */
  disagreesWithRecorded: boolean;
};

type RecordedStop = {
  arrivedAt: Date | null;
  departedAt: Date | null;
  arrivalVisitId: string | null;
  departureVisitId: string | null;
};

function endOf(visit: PresenceVisit) {
  return visit.exitedAt ?? visit.lastInsideAt;
}

function overlapMs(visit: PresenceVisit, from: Date, to: Date) {
  return (
    Math.min(endOf(visit).getTime(), to.getTime()) -
    Math.max(visit.enteredAt.getTime(), from.getTime())
  );
}

/**
 * Proof the truck was at the stop, from the geofence engine's confirmed
 * visits to it: the visit a recorded time rests on, else the visit that
 * overlaps the recorded arrival and departure longest. Null when there is
 * none, which is normal when tracking was off; evidence never creates or
 * changes a charge.
 */
export function presenceEvidence(
  stop: RecordedStop,
  visits: PresenceVisit[]
): PresenceEvidence | null {
  const linked = visits.find(
    (visit) =>
      visit.id === stop.arrivalVisitId || visit.id === stop.departureVisitId
  );

  const visit = linked ?? bestOverlap(stop, visits);

  if (!visit) {
    return null;
  }

  const dwellMinutes = Math.round(
    (endOf(visit).getTime() - visit.enteredAt.getTime()) / 60_000
  );

  const recordedMinutes =
    stop.arrivedAt && stop.departedAt
      ? Math.round(
          (stop.departedAt.getTime() - stop.arrivedAt.getTime()) / 60_000
        )
      : null;

  return {
    visitId: visit.id,
    enteredAt: visit.enteredAt,
    exitedAt: visit.exitedAt,
    dwellMinutes,
    disagreesWithRecorded:
      recordedMinutes !== null &&
      Math.abs(dwellMinutes - recordedMinutes) > PRESENCE_DISAGREEMENT_MINUTES,
  };
}

function bestOverlap(stop: RecordedStop, visits: PresenceVisit[]) {
  if (!(stop.arrivedAt && stop.departedAt)) {
    return null;
  }

  let best: { visit: PresenceVisit; overlap: number } | null = null;

  for (const visit of visits) {
    const overlap = overlapMs(visit, stop.arrivedAt, stop.departedAt);

    if (overlap > 0 && (!best || overlap > best.overlap)) {
      best = { visit, overlap };
    }
  }

  return best?.visit ?? null;
}
