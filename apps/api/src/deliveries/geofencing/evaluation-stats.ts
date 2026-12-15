import type { OpenVisit, VisitEvaluation } from "./geofence-evaluator";
import type { VisitFact } from "./visit-consequences.service";

/** What one evaluation did, for logs and lag (counts and times only, no positions). */
export type EvaluationStats = {
  points: number;
  replays: number;
  /** When the oldest evaluated point was received (null: none evaluated). */
  oldestReceivedAt: Date | null;
  opened: number;
  confirmed: number;
  closed: number;
};

export const NO_STATS: EvaluationStats = {
  points: 0,
  replays: 0,
  oldestReceivedAt: null,
  opened: 0,
  confirmed: 0,
  closed: 0,
};

type VisitKey = Pick<OpenVisit, "placeId" | "enteredAt">;

/** Visits the evaluation started that were not open before it. */
export function openedVisits(
  openBefore: readonly VisitKey[],
  evaluation: VisitEvaluation
) {
  const wasOpen = new Set(
    openBefore.map((visit) => `${visit.placeId}@${visit.enteredAt.getTime()}`)
  );

  return [...evaluation.open, ...evaluation.closed].filter(
    (visit) => !wasOpen.has(`${visit.placeId}@${visit.enteredAt.getTime()}`)
  ).length;
}

export function statsFor(input: {
  points: readonly { receivedAt: Date }[];
  replayed: boolean;
  opened: number;
  facts: readonly VisitFact[];
}): EvaluationStats {
  const received = input.points.map((point) => point.receivedAt.getTime());

  return {
    points: input.points.length,
    replays: input.replayed ? 1 : 0,
    oldestReceivedAt:
      received.length > 0 ? new Date(Math.min(...received)) : null,
    opened: input.opened,
    confirmed: input.facts.filter((fact) => fact.kind === "confirmed").length,
    closed: input.facts.filter((fact) => fact.kind === "closed").length,
  };
}

export function addStats(
  total: EvaluationStats,
  page: EvaluationStats
): EvaluationStats {
  const oldest = [total.oldestReceivedAt, page.oldestReceivedAt].filter(
    (at): at is Date => at !== null
  );

  return {
    points: total.points + page.points,
    replays: total.replays + page.replays,
    oldestReceivedAt:
      oldest.length > 0
        ? new Date(Math.min(...oldest.map((at) => at.getTime())))
        : null,
    opened: total.opened + page.opened,
    confirmed: total.confirmed + page.confirmed,
    closed: total.closed + page.closed,
  };
}
