import { Injectable } from "@nestjs/common";

import type {
  ClosedVisit,
  OpenVisit,
  VisitEvaluation,
} from "./geofence-evaluator";
import type {
  EvaluationContext,
  VisitFact,
} from "./visit-consequences.service";
import type { StoredVisit } from "./visit-replay";
import type { VisitStore } from "./visit-store";

type VisitKey = Pick<OpenVisit, "placeId" | "enteredAt">;

function sameVisit(left: VisitKey, right: VisitKey) {
  return (
    left.placeId === right.placeId &&
    left.enteredAt.getTime() === right.enteredAt.getTime()
  );
}

function visitFact(
  store: VisitStore,
  kind: VisitFact["kind"],
  visitId: string,
  visit: VisitKey & { confirmedAt: Date; exitedAt?: Date }
): VisitFact {
  return {
    place: store.place,
    kind,
    visitId,
    placeId: visit.placeId,
    enteredAt: visit.enteredAt,
    confirmedAt: visit.confirmedAt,
    exitedAt: visit.exitedAt,
  };
}

/**
 * Writes the engine's visit transitions and reports each new fact once: a
 * confirmation when a visit first gets `confirmedAt`, a close when its exit
 * is written. Inserts use the natural key, so a duplicate writes nothing and
 * reports nothing. The same transitions apply to every place kind; the
 * store says where they are kept. Callers hold the delivery lock.
 */
@Injectable()
export class VisitWriter {
  /** Writes the evaluation's changes to the open visits it started from. */
  async record(
    store: VisitStore,
    context: EvaluationContext,
    openBefore: readonly StoredVisit[],
    evaluation: VisitEvaluation
  ): Promise<VisitFact[]> {
    const facts: VisitFact[] = [];

    const storedFor = (visit: VisitKey) =>
      openBefore.find((stored) => sameVisit(stored, visit));

    // Ends first: a return visit to the same stop opens a new row.
    for (const visit of evaluation.discarded) {
      const stored = storedFor(visit);

      if (stored) {
        // oxlint-disable-next-line eslint/no-await-in-loop -- One transaction connection runs its queries in order.
        await store.deleteOpenVisit(stored.id);
      }
    }

    for (const visit of evaluation.closed) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- One transaction connection runs its queries in order.
      const closedFacts = await this.recordClosed(
        store,
        context,
        visit,
        storedFor(visit)
      );

      facts.push(...closedFacts);
    }

    for (const visit of evaluation.open) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- One transaction connection runs its queries in order.
      const openFacts = await this.recordOpen(
        store,
        context,
        visit,
        storedFor(visit)
      );

      facts.push(...openFacts);
    }

    return facts;
  }

  async recordClosed(
    store: VisitStore,
    context: EvaluationContext,
    visit: ClosedVisit,
    stored?: StoredVisit
  ): Promise<VisitFact[]> {
    const fields = {
      confirmedAt: visit.confirmedAt,
      lastInsideAt: visit.lastInsideAt,
      exitedAt: visit.exitedAt,
      exitPendingSince: null,
      exitPendingPoints: 0,
    };

    const visitId = await this.upsert(store, context, stored, {
      ...visit,
      ...fields,
    });

    if (!visitId) {
      return [];
    }

    const facts: VisitFact[] = [];

    if (!stored?.confirmedAt) {
      facts.push(visitFact(store, "confirmed", visitId, visit));
    }

    facts.push(visitFact(store, "closed", visitId, visit));

    return facts;
  }

  async recordOpen(
    store: VisitStore,
    context: EvaluationContext,
    visit: OpenVisit,
    stored?: StoredVisit
  ): Promise<VisitFact[]> {
    const visitId = await this.upsert(store, context, stored, visit);

    const newlyConfirmed =
      visitId !== null && visit.confirmedAt !== null && !stored?.confirmedAt;

    return newlyConfirmed && visit.confirmedAt
      ? [
          visitFact(store, "confirmed", visitId, {
            ...visit,
            confirmedAt: visit.confirmedAt,
          }),
        ]
      : [];
  }

  /** Updates the stored open visit, or inserts the visit; returns its id (null: a duplicate). */
  private async upsert(
    store: VisitStore,
    context: EvaluationContext,
    stored: StoredVisit | undefined,
    visit: OpenVisit & { exitedAt?: Date | null }
  ) {
    if (!stored) {
      return store.insertVisit(context, visit);
    }

    await store.updateOpenVisit(stored.id, {
      confirmedAt: visit.confirmedAt,
      lastInsideAt: visit.lastInsideAt,
      exitedAt: visit.exitedAt ?? null,
      exitPendingSince: visit.exitPendingSince,
      exitPendingPoints: visit.exitPendingPoints,
    });

    return stored.id;
  }
}
