import { Injectable } from "@nestjs/common";

import { OUTBOX_TOPICS } from "@/core/outbox/outbox-topics";
import { OutboxWriter } from "@/core/outbox/outbox-writer.service";

import type {
  EvaluationContext,
  VisitFact,
} from "./visit-consequences.service";
import { ZoneVisitsRepository } from "./zone-visits.repository";

/**
 * Company zone consequences (Part E2): a confirmed visit records "entered"
 * and a closed one "exited", each only when the zone asks to be told.
 * Notifications turn the fact into a notification after commit; each visit
 * notifies once, since the notification's dedupe key is the visit.
 */
@Injectable()
export class ZoneAlertsService {
  constructor(
    private readonly zoneVisits: ZoneVisitsRepository,
    private readonly outbox: OutboxWriter
  ) {}

  async afterZoneFacts({ session }: EvaluationContext, facts: VisitFact[]) {
    if (facts.length === 0) {
      return;
    }

    const zoneIds = [...new Set(facts.map((fact) => fact.placeId))];

    const zones = await this.zoneVisits.findZones(
      session.organizationId,
      zoneIds
    );

    for (const fact of facts) {
      const zone = zones.find((candidate) => candidate.id === fact.placeId);

      const wanted =
        fact.kind === "confirmed" ? zone?.notifyOnEnter : zone?.notifyOnExit;

      if (!(zone && wanted)) {
        continue;
      }

      // oxlint-disable-next-line eslint/no-await-in-loop -- One transaction connection runs its queries in order.
      await this.outbox.add(
        fact.kind === "confirmed"
          ? OUTBOX_TOPICS.zoneEntered
          : OUTBOX_TOPICS.zoneExited,
        session.deliveryId,
        {
          version: 1,
          deliveryId: session.deliveryId,
          zoneId: zone.id,
          visitId: fact.visitId,
          actorId: session.driverId,
        }
      );
    }
  }
}
