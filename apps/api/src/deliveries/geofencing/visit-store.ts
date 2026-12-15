import type { OpenVisit } from "./geofence-evaluator";
import type { EvaluationContext } from "./visit-consequences.service";
import type { StoredVisit } from "./visit-replay";

/** What the engine records: visits to the delivery's stops, or to company zones. */
export type VisitPlace = "stop" | "zone";

export type OpenVisitChanges = Partial<{
  enteredAt: Date;
  confirmedAt: Date | null;
  lastInsideAt: Date;
  exitedAt: Date | null;
  exitPendingSince: Date | null;
  exitPendingPoints: number;
}>;

/**
 * Where visits of one place kind are kept. Stop and zone visits follow the
 * same rules and transitions; only their tables and owners differ.
 */
export type VisitStore = {
  place: VisitPlace;
  /**
   * Which of `placeIds` the containment query still considers. A visit to a
   * place that dropped out (archived, not located) is left as it is: the
   * truck did not leave it, so it is neither closed nor reported.
   */
  watchedPlaceIds: (
    context: EvaluationContext,
    placeIds: string[]
  ) => Promise<Set<string>>;
  findOpenVisits: (sessionId: string) => Promise<StoredVisit[]>;
  findVisitsSince: (sessionId: string, from: Date) => Promise<StoredVisit[]>;
  /** Inserts a visit; a duplicate of its natural key writes nothing (null). */
  insertVisit: (
    context: EvaluationContext,
    visit: OpenVisit & { exitedAt?: Date | null }
  ) => Promise<string | null>;
  updateOpenVisit: (id: string, changes: OpenVisitChanges) => Promise<void>;
  deleteOpenVisit: (id: string) => Promise<void>;
};
