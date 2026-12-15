import { GEOFENCE_THRESHOLDS } from "@/geofences/geofence.thresholds";

import { reliableSamples } from "../tracking/trip-summary/trip-movement";

/**
 * The geofence engine's rules over time, as pure functions. Geometry is not
 * decided here: each point arrives with the places (stops, zones) whose
 * arrival area and exit boundary contain it, as PostGIS computed them. This
 * file turns those inside/outside flags into visits.
 */

/** A point with the places PostGIS found it inside. */
export type FlaggedPoint = {
  sessionId: string;
  sequence: number;
  capturedAt: Date;
  receivedAt: Date;
  latitude: number;
  longitude: number;
  accuracy: number | null;
  /** Places whose arrival area contains the point. */
  insideArrival: readonly string[];
  /** Places whose exit boundary contains the point (a superset of the above). */
  insideExit: readonly string[];
};

/** The engine's state for one place: an open visit, its pending exit included. */
export type OpenVisit = {
  placeId: string;
  enteredAt: Date;
  confirmedAt: Date | null;
  lastInsideAt: Date;
  exitPendingSince: Date | null;
  exitPendingPoints: number;
};

export type ClosedVisit = Omit<
  OpenVisit,
  "confirmedAt" | "exitPendingSince" | "exitPendingPoints"
> & { confirmedAt: Date; exitedAt: Date };

export type VisitRules = {
  /** Staying inside this long confirms the visit. */
  dwellMs: number;
  exitConfirmationMs: number;
  exitConfirmationPoints: number;
};

export const STOP_VISIT_RULES: VisitRules = {
  dwellMs: GEOFENCE_THRESHOLDS.arrivalDwellMs,
  exitConfirmationMs: GEOFENCE_THRESHOLDS.exitConfirmationMs,
  exitConfirmationPoints: GEOFENCE_THRESHOLDS.exitConfirmationPoints,
};

export const ZONE_VISIT_RULES: VisitRules = {
  ...STOP_VISIT_RULES,
  dwellMs: GEOFENCE_THRESHOLDS.zoneDwellMs,
};

export type VisitEvaluation = {
  /** Visits still open after the points, keyed by place. */
  open: OpenVisit[];
  /** Confirmed visits whose exit was confirmed. */
  closed: ClosedVisit[];
  /** Unconfirmed visits that ended: drive-bys, to forget. */
  discarded: OpenVisit[];
};

/**
 * Applies `points` (one session, in capture order, already filtered) to the
 * open visits. A visit opens at the first point inside a place's arrival
 * area and is confirmed once the truck has stayed for `dwellMs`. It closes
 * once the truck has been outside the exit boundary for
 * `exitConfirmationMs` or `exitConfirmationPoints` points, whichever comes
 * first, with `exitedAt` the last inside capture time. A silence while
 * inside never closes a visit; an unconfirmed visit that ends is discarded.
 */
export function evaluateVisits(
  initialOpen: readonly OpenVisit[],
  points: readonly FlaggedPoint[],
  rules: VisitRules
): VisitEvaluation {
  const open = new Map(
    initialOpen.map((visit) => [visit.placeId, { ...visit }] as const)
  );

  const closed: ClosedVisit[] = [];
  const discarded: OpenVisit[] = [];

  for (const point of points) {
    openEnteredPlaces(open, point);

    for (const visit of open.values()) {
      if (point.insideExit.includes(visit.placeId)) {
        stayInside(visit, point.capturedAt, rules);
        continue;
      }

      if (!exitConfirmed(visit, point.capturedAt, rules)) {
        continue;
      }

      open.delete(visit.placeId);

      if (visit.confirmedAt) {
        closed.push(closedVisit(visit, visit.confirmedAt));
      } else {
        discarded.push(visit);
      }
    }
  }

  return { open: [...open.values()], closed, discarded };
}

function openEnteredPlaces(open: Map<string, OpenVisit>, point: FlaggedPoint) {
  for (const placeId of point.insideArrival) {
    if (!open.has(placeId)) {
      open.set(placeId, {
        placeId,
        enteredAt: point.capturedAt,
        confirmedAt: null,
        lastInsideAt: point.capturedAt,
        exitPendingSince: null,
        exitPendingPoints: 0,
      });
    }
  }
}

function stayInside(visit: OpenVisit, capturedAt: Date, rules: VisitRules) {
  visit.lastInsideAt = capturedAt;
  visit.exitPendingSince = null;
  visit.exitPendingPoints = 0;

  if (
    !visit.confirmedAt &&
    capturedAt.getTime() - visit.enteredAt.getTime() >= rules.dwellMs
  ) {
    visit.confirmedAt = capturedAt;
  }
}

/** Counts a point outside the exit boundary; true once the exit is confirmed. */
function exitConfirmed(visit: OpenVisit, capturedAt: Date, rules: VisitRules) {
  visit.exitPendingSince ??= capturedAt;
  visit.exitPendingPoints += 1;

  return (
    visit.exitPendingPoints >= rules.exitConfirmationPoints ||
    capturedAt.getTime() - visit.exitPendingSince.getTime() >=
      rules.exitConfirmationMs
  );
}

function closedVisit(visit: OpenVisit, confirmedAt: Date): ClosedVisit {
  return {
    placeId: visit.placeId,
    enteredAt: visit.enteredAt,
    confirmedAt,
    lastInsideAt: visit.lastInsideAt,
    exitedAt: visit.lastInsideAt,
  };
}

/**
 * The points the engine may evaluate now, in sequence order: those after the
 * cursor up to the first missing sequence. A gap is waited for until a point
 * after it has been received `gapGraceMs` ago (an upload may still be in
 * flight); after that it is treated as a point the phone never sent. The
 * phone numbers its fixes consecutively in capture order.
 *
 * `points` must be one session's points after `cursor`, in sequence order.
 */
export function evaluablePoints<
  Point extends Pick<FlaggedPoint, "sequence" | "receivedAt">,
>(
  points: readonly Point[],
  cursor: number | null,
  now: Date,
  gapGraceMs: number = GEOFENCE_THRESHOLDS.sequenceGapGraceMs
): Point[] {
  const evaluable: Point[] = [];
  let expected = cursor === null ? null : cursor + 1;

  for (const point of points) {
    const waitingForGap =
      expected !== null &&
      point.sequence !== expected &&
      now.getTime() - point.receivedAt.getTime() < gapGraceMs;

    if (waitingForGap) {
      break;
    }

    evaluable.push(point);
    expected = point.sequence + 1;
  }

  return evaluable;
}

/**
 * The points the rules run on: within the session's cutoff, accurate enough
 * and not isolated spikes (the trip summary's filters), in capture order.
 */
export function usablePoints<Point extends FlaggedPoint>(
  points: readonly Point[],
  cutoffMs: number
): Point[] {
  const withinCutoff = points
    .filter((point) => point.capturedAt.getTime() <= cutoffMs)
    .toSorted(
      (left, right) =>
        left.capturedAt.getTime() - right.capturedAt.getTime() ||
        left.sequence - right.sequence
    );

  return reliableSamples(withinCutoff);
}
