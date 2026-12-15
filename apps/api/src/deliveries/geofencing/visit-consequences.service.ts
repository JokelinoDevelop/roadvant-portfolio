import { Injectable } from "@nestjs/common";

import type {
  DeliveryStop,
  DeliveryTrackingSession,
} from "@/core/database/schemas";
import { CustomerLocationsService } from "@/customers/locations/customer-locations.service";

import { stopLabelFor, stopVisitActivityId } from "../activity/activity-event";
import { ActivityWriterRepository } from "../activity/activity-writer.repository";
import { DetectedStopProgressService } from "./detected-stop-progress.service";
import { StopVisitsRepository } from "./stop-visits.repository";
import { StopWarningsService } from "./stop-warnings.service";
import type { StationaryPeriod } from "./stopped-en-route";
import type { VisitPlace } from "./visit-store";
import { ZoneAlertsService } from "./zone-alerts.service";

export type EvaluationSession = Pick<
  DeliveryTrackingSession,
  | "id"
  | "organizationId"
  | "deliveryId"
  | "requestId"
  | "driverId"
  | "serverStartedAt"
  | "clientStartedAt"
  | "clientStoppedAt"
  | "endedAt"
> & {
  cursor: number | null;
  rewind: number | null;
  routeOffSince: Date | null;
  stationary: StationaryPeriod | null;
};

export type EvaluationStop = Pick<
  DeliveryStop,
  | "id"
  | "position"
  | "type"
  | "locationName"
  | "customerLocationId"
  | "arrivedAt"
  | "departedAt"
  | "latitude"
  | "longitude"
>;

/** What one evaluation knows about its session and the delivery's current stops. */
export type EvaluationContext = {
  session: EvaluationSession;
  stops: EvaluationStop[];
};

/** A new fact from the engine: a visit was confirmed, or a confirmed visit closed. */
export type VisitFact = {
  place: VisitPlace;
  kind: "confirmed" | "closed";
  visitId: string;
  placeId: string;
  enteredAt: Date;
  confirmedAt: Date;
  exitedAt?: Date;
};

/**
 * The seam between facts and decisions. Called inside the evaluator's
 * transaction, under the delivery lock, after the facts were written; each
 * consumer of visits is a call from here. Facts are delivered once: the
 * engine emits a transition only when it writes it.
 */
@Injectable()
export class VisitConsequencesService {
  constructor(
    private readonly activity: ActivityWriterRepository,
    private readonly visits: StopVisitsRepository,
    private readonly stopProgress: DetectedStopProgressService,
    private readonly warnings: StopWarningsService,
    private readonly customerLocations: CustomerLocationsService,
    private readonly zoneAlerts: ZoneAlertsService
  ) {}

  /**
   * Runs the consumers after an evaluation, even one without new facts (a
   * stop change may make an earlier visit count). Zone facts go to the zone
   * alerts; the stop consumers see stop facts only.
   * @returns whether the next stop may have changed, for after-commit work.
   */
  async afterEvaluation(
    context: EvaluationContext,
    allFacts: VisitFact[]
  ): Promise<{ nextStopChanged: boolean }> {
    const facts = allFacts.filter((fact) => fact.place === "stop");

    await this.zoneAlerts.afterZoneFacts(
      context,
      allFacts.filter((fact) => fact.place === "zone")
    );

    await this.refreshFacilityWaitTimes(context, facts);

    const state = await this.visits.findDetectionState(context.session);

    if (!state) {
      return { nextStopChanged: false };
    }

    // With detection off, confirmed visits are shown as facts in the activity.
    if (!state.autoStopProgressEnabled) {
      for (const fact of facts) {
        if (fact.kind === "confirmed") {
          // oxlint-disable-next-line eslint/no-await-in-loop -- One transaction connection runs its queries in order.
          await this.recordVisitActivity(context, fact);
        }
      }

      return { nextStopChanged: false };
    }

    if (!DetectedStopProgressService.mayRecord(state)) {
      return { nextStopChanged: false };
    }

    const nextStopChanged = await this.stopProgress.reconcile(context.session);
    await this.flagOutOfOrderVisits(context, facts);

    return { nextStopChanged };
  }

  /**
   * A visit confirmed at a stop that is still not next and not arrived (after
   * detection had its turn) is a stop visited out of order.
   */
  private async flagOutOfOrderVisits(
    { session }: EvaluationContext,
    facts: VisitFact[]
  ) {
    const confirmed = facts.filter((fact) => fact.kind === "confirmed");

    if (confirmed.length === 0) {
      return;
    }

    const stops = await this.visits.findStops(session.deliveryId);
    const next = stops.find((stop) => !stop.departedAt);

    for (const fact of confirmed) {
      const stop = stops.find((candidate) => candidate.id === fact.placeId);

      if (stop && !stop.arrivedAt && stop.id !== next?.id) {
        // oxlint-disable-next-line eslint/no-await-in-loop -- One transaction connection runs its queries in order.
        await this.warnings.flagVisitedOutOfOrder(stop.id, fact.confirmedAt);
      }
    }
  }

  /** A closed visit at a saved facility updates its wait times (Part D). */
  private async refreshFacilityWaitTimes(
    { stops }: EvaluationContext,
    facts: VisitFact[]
  ) {
    const locationIds = new Set(
      facts.flatMap((fact) => {
        const stop = stops.find((candidate) => candidate.id === fact.placeId);

        return fact.kind === "closed" && stop?.customerLocationId
          ? [stop.customerLocationId]
          : [];
      })
    );

    for (const locationId of locationIds) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- One transaction connection runs its queries in order.
      await this.customerLocations.refreshWaitTimes(locationId);
    }
  }

  /** Makes a confirmed visit visible in the delivery's activity. */
  private async recordVisitActivity(
    { session, stops }: EvaluationContext,
    fact: VisitFact
  ) {
    const stop = stops.find((candidate) => candidate.id === fact.placeId);

    if (!stop) {
      return;
    }

    await this.activity.append({
      id: stopVisitActivityId(fact.visitId),
      deliveryId: session.deliveryId,
      occurredAt: fact.enteredAt,
      actorId: null,
      details: {
        kind: "stop_visit",
        visitId: fact.visitId,
        stopId: stop.id,
        stopLabel: stopLabelFor(stop),
        enteredAt: fact.enteredAt.toISOString(),
      },
    });
  }
}
