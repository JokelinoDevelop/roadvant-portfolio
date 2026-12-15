import { Injectable } from "@nestjs/common";

import type { ContainmentPoint } from "./containment.repository";
import { STOP_VISIT_RULES, ZONE_VISIT_RULES } from "./geofence-evaluator";
import type { FlaggedPoint, VisitRules } from "./geofence-evaluator";
import { StopVisitsRepository } from "./stop-visits.repository";
import type { EvaluationContext } from "./visit-consequences.service";
import type { VisitStore } from "./visit-store";
import { ZoneVisitsRepository } from "./zone-visits.repository";

/** Points read and evaluated per transaction. */
export const EVALUATION_PAGE_SIZE = 500;

/** One kind of place the engine tracks visits to, and its rules. */
export type VisitTrack = {
  store: VisitStore;
  rules: VisitRules;
  /** The point as flagged for this kind of place. */
  flags: (point: ContainmentPoint) => FlaggedPoint;
};

function zoneFlags(point: ContainmentPoint): FlaggedPoint {
  return {
    ...point,
    insideArrival: point.zoneInsideArrival,
    insideExit: point.zoneInsideExit,
  };
}

/** The stop the truck is heading to: the first not yet departed. */
export function nextStopIdOf({ stops }: EvaluationContext) {
  return stops.find((stop) => !stop.departedAt)?.id ?? null;
}

/**
 * The kinds of places visits are tracked for, in evaluation order: the
 * delivery's stops, then the organization's company zones.
 */
@Injectable()
export class VisitTracks {
  readonly all: readonly VisitTrack[];

  constructor(stops: StopVisitsRepository, zones: ZoneVisitsRepository) {
    this.all = [
      { store: stops, rules: STOP_VISIT_RULES, flags: (point) => point },
      { store: zones, rules: ZONE_VISIT_RULES, flags: zoneFlags },
    ];
  }
}
