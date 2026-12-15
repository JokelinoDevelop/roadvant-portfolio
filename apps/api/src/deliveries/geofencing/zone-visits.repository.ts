import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import { and, eq, gte, inArray, isNull, or } from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import { organizationZones, zoneVisits } from "@/core/database/schemas";

import type { OpenVisit } from "./geofence-evaluator";
import type { EvaluationContext } from "./visit-consequences.service";
import type { StoredVisit } from "./visit-replay";
import type { OpenVisitChanges, VisitStore } from "./visit-store";

const STORED_VISIT_COLUMNS = {
  id: zoneVisits.id,
  placeId: zoneVisits.zoneId,
  enteredAt: zoneVisits.enteredAt,
  confirmedAt: zoneVisits.confirmedAt,
  lastInsideAt: zoneVisits.lastInsideAt,
  exitedAt: zoneVisits.exitedAt,
  exitPendingSince: zoneVisits.exitPendingSince,
  exitPendingPoints: zoneVisits.exitPendingPoints,
};

/** Company zone visits, written by the geofence engine under the delivery lock. */
@Injectable()
export class ZoneVisitsRepository implements VisitStore {
  readonly place = "zone" as const;

  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  findOpenVisits(sessionId: string): Promise<StoredVisit[]> {
    return this.txHost.tx
      .select(STORED_VISIT_COLUMNS)
      .from(zoneVisits)
      .where(
        and(eq(zoneVisits.sessionId, sessionId), isNull(zoneVisits.exitedAt))
      );
  }

  findVisitsSince(sessionId: string, from: Date): Promise<StoredVisit[]> {
    return this.txHost.tx
      .select(STORED_VISIT_COLUMNS)
      .from(zoneVisits)
      .where(
        and(
          eq(zoneVisits.sessionId, sessionId),
          or(isNull(zoneVisits.exitedAt), gte(zoneVisits.exitedAt, from))
        )
      );
  }

  async insertVisit(
    { session }: EvaluationContext,
    visit: OpenVisit & { exitedAt?: Date | null }
  ) {
    const [inserted] = await this.txHost.tx
      .insert(zoneVisits)
      .values({
        organizationId: session.organizationId,
        deliveryId: session.deliveryId,
        sessionId: session.id,
        zoneId: visit.placeId,
        enteredAt: visit.enteredAt,
        confirmedAt: visit.confirmedAt,
        lastInsideAt: visit.lastInsideAt,
        exitedAt: visit.exitedAt ?? null,
        exitPendingSince: visit.exitPendingSince,
        exitPendingPoints: visit.exitPendingPoints,
      })
      .onConflictDoNothing()
      .returning({ id: zoneVisits.id });

    return inserted?.id ?? null;
  }

  async updateOpenVisit(id: string, changes: OpenVisitChanges) {
    await this.txHost.tx
      .update(zoneVisits)
      .set(changes)
      .where(and(eq(zoneVisits.id, id), isNull(zoneVisits.exitedAt)));
  }

  async deleteOpenVisit(id: string) {
    await this.txHost.tx
      .delete(zoneVisits)
      .where(and(eq(zoneVisits.id, id), isNull(zoneVisits.exitedAt)));
  }

  /** Active zones (the containment query's candidates) among `zoneIds`. */
  async watchedPlaceIds(
    { session }: EvaluationContext,
    zoneIds: string[]
  ): Promise<Set<string>> {
    const zones = await this.findZones(session.organizationId, zoneIds);

    return new Set(zones.map((zone) => zone.id));
  }

  /** The active zones the facts are about, for their notification settings. */
  findZones(organizationId: string, zoneIds: string[]) {
    if (zoneIds.length === 0) {
      return Promise.resolve([]);
    }

    return this.txHost.tx
      .select({
        id: organizationZones.id,
        name: organizationZones.name,
        notifyOnEnter: organizationZones.notifyOnEnter,
        notifyOnExit: organizationZones.notifyOnExit,
      })
      .from(organizationZones)
      .where(
        and(
          eq(organizationZones.organizationId, organizationId),
          inArray(organizationZones.id, zoneIds),
          isNull(organizationZones.archivedAt)
        )
      );
  }
}
