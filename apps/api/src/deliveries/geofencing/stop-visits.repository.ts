import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import { and, asc, eq, gte, isNotNull, isNull, or } from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import {
  deliveries,
  deliveryStops,
  driverRequests,
  organizations,
  stopVisits,
} from "@/core/database/schemas";

import type { OpenVisit } from "./geofence-evaluator";
import type { EvaluationContext } from "./visit-consequences.service";
import type { StoredVisit } from "./visit-replay";
import type { OpenVisitChanges, VisitStore } from "./visit-store";

const STORED_VISIT_COLUMNS = {
  id: stopVisits.id,
  placeId: stopVisits.stopId,
  enteredAt: stopVisits.enteredAt,
  confirmedAt: stopVisits.confirmedAt,
  lastInsideAt: stopVisits.lastInsideAt,
  exitedAt: stopVisits.exitedAt,
  exitPendingSince: stopVisits.exitPendingSince,
  exitPendingPoints: stopVisits.exitPendingPoints,
};

/** Stop visits, written by the geofence engine under the delivery lock. */
@Injectable()
export class StopVisitsRepository implements VisitStore {
  readonly place = "stop" as const;

  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  /** The delivery's current stops as evaluation and its consequences need them. */
  findStops(deliveryId: string) {
    return this.txHost.tx
      .select({
        id: deliveryStops.id,
        position: deliveryStops.position,
        type: deliveryStops.type,
        locationName: deliveryStops.locationName,
        customerLocationId: deliveryStops.customerLocationId,
        arrivedAt: deliveryStops.arrivedAt,
        departedAt: deliveryStops.departedAt,
        latitude: deliveryStops.latitude,
        longitude: deliveryStops.longitude,
      })
      .from(deliveryStops)
      .where(
        and(
          eq(deliveryStops.deliveryId, deliveryId),
          isNull(deliveryStops.archivedAt)
        )
      )
      .orderBy(asc(deliveryStops.position));
  }

  /** Stops the containment query can place a truck in: current and located. */
  watchedPlaceIds({ stops }: EvaluationContext): Promise<Set<string>> {
    return Promise.resolve(
      new Set(
        stops
          .filter((stop) => stop.latitude !== null && stop.longitude !== null)
          .map((stop) => stop.id)
      )
    );
  }

  findOpenVisits(sessionId: string): Promise<StoredVisit[]> {
    return this.txHost.tx
      .select(STORED_VISIT_COLUMNS)
      .from(stopVisits)
      .where(
        and(eq(stopVisits.sessionId, sessionId), isNull(stopVisits.exitedAt))
      );
  }

  /** The session's visits that were open at any time from `from` on. */
  findVisitsSince(sessionId: string, from: Date): Promise<StoredVisit[]> {
    return this.txHost.tx
      .select(STORED_VISIT_COLUMNS)
      .from(stopVisits)
      .where(
        and(
          eq(stopVisits.sessionId, sessionId),
          or(isNull(stopVisits.exitedAt), gte(stopVisits.exitedAt, from))
        )
      );
  }

  /** Inserts a visit; a duplicate of its natural key writes nothing (null). */
  async insertVisit(
    { session, stops }: EvaluationContext,
    visit: OpenVisit & { exitedAt?: Date | null }
  ) {
    const stop = stops.find((known) => known.id === visit.placeId);

    const [inserted] = await this.txHost.tx
      .insert(stopVisits)
      .values({
        organizationId: session.organizationId,
        deliveryId: session.deliveryId,
        sessionId: session.id,
        stopId: visit.placeId,
        customerLocationId: stop?.customerLocationId ?? null,
        enteredAt: visit.enteredAt,
        confirmedAt: visit.confirmedAt,
        lastInsideAt: visit.lastInsideAt,
        exitedAt: visit.exitedAt ?? null,
        exitPendingSince: visit.exitPendingSince,
        exitPendingPoints: visit.exitPendingPoints,
      })
      .onConflictDoNothing()
      .returning({ id: stopVisits.id });

    return inserted?.id ?? null;
  }

  /** Changes an open visit; a closed one is immutable and stays as it is. */
  async updateOpenVisit(id: string, changes: OpenVisitChanges) {
    await this.txHost.tx
      .update(stopVisits)
      .set(changes)
      .where(and(eq(stopVisits.id, id), isNull(stopVisits.exitedAt)));
  }

  async deleteOpenVisit(id: string) {
    await this.txHost.tx
      .delete(stopVisits)
      .where(and(eq(stopVisits.id, id), isNull(stopVisits.exitedAt)));
  }

  /** Confirmed visits of a delivery for the broker, oldest first. */
  listForDelivery(organizationId: string, deliveryId: string) {
    return this.txHost.tx
      .select({
        id: stopVisits.id,
        stopId: stopVisits.stopId,
        sessionId: stopVisits.sessionId,
        enteredAt: stopVisits.enteredAt,
        confirmedAt: stopVisits.confirmedAt,
        exitedAt: stopVisits.exitedAt,
        lastInsideAt: stopVisits.lastInsideAt,
      })
      .from(stopVisits)
      .where(
        and(
          eq(stopVisits.organizationId, organizationId),
          eq(stopVisits.deliveryId, deliveryId),
          isNotNull(stopVisits.confirmedAt)
        )
      )
      .orderBy(asc(stopVisits.enteredAt), asc(stopVisits.id));
  }

  /**
   * What decides whether detection may record progress: the organization's
   * switch, the delivery's status and the session's assignment.
   */
  async findDetectionState(session: {
    organizationId: string;
    deliveryId: string;
    requestId: string;
  }) {
    const [state] = await this.txHost.tx
      .select({
        autoStopProgressEnabled: organizations.autoStopProgressEnabled,
        deliveryStatus: deliveries.status,
        assignmentState: driverRequests.state,
        assignmentStartedAt: driverRequests.startedAt,
      })
      .from(deliveries)
      .innerJoin(organizations, eq(organizations.id, deliveries.organizationId))
      .innerJoin(
        driverRequests,
        and(
          eq(driverRequests.id, session.requestId),
          eq(driverRequests.deliveryId, deliveries.id)
        )
      )
      .where(
        and(
          eq(deliveries.organizationId, session.organizationId),
          eq(deliveries.id, session.deliveryId)
        )
      );

    return state ?? null;
  }

  /** The earliest confirmed visit to the stop entered at or after `since` (null: any). */
  async findFirstConfirmedVisit(
    deliveryId: string,
    stopId: string,
    since: Date | null
  ) {
    const [visit] = await this.txHost.tx
      .select({ id: stopVisits.id, enteredAt: stopVisits.enteredAt })
      .from(stopVisits)
      .where(
        and(
          eq(stopVisits.deliveryId, deliveryId),
          eq(stopVisits.stopId, stopId),
          isNotNull(stopVisits.confirmedAt),
          since === null ? undefined : gte(stopVisits.enteredAt, since)
        )
      )
      .orderBy(asc(stopVisits.enteredAt))
      .limit(1);

    return visit ?? null;
  }

  /** The earliest closed visit to the stop that the truck left at or after `after`. */
  async findFirstExitAfter(deliveryId: string, stopId: string, after: Date) {
    const [visit] = await this.txHost.tx
      .select({ id: stopVisits.id, exitedAt: stopVisits.exitedAt })
      .from(stopVisits)
      .where(
        and(
          eq(stopVisits.deliveryId, deliveryId),
          eq(stopVisits.stopId, stopId),
          gte(stopVisits.exitedAt, after)
        )
      )
      .orderBy(asc(stopVisits.exitedAt))
      .limit(1);

    return visit?.exitedAt ? { id: visit.id, exitedAt: visit.exitedAt } : null;
  }
}
