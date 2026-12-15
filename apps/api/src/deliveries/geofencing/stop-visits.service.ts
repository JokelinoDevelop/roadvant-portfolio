import { Injectable } from "@nestjs/common";

import { DeliveryTransactionsService } from "../delivery/delivery-transactions.service";
import { trackingCutoff } from "../tracking/tracking-time";
import { ContainmentRepository } from "./containment.repository";
import { NO_STATS, openedVisits, statsFor } from "./evaluation-stats";
import type { EvaluationStats } from "./evaluation-stats";
import {
  evaluablePoints,
  evaluateVisits,
  usablePoints,
} from "./geofence-evaluator";
import type { FlaggedPoint } from "./geofence-evaluator";
import { GeofenceSessionsRepository } from "./geofence-sessions.repository";
import { offRouteSinceAfter } from "./off-route";
import { StopVisitsRepository } from "./stop-visits.repository";
import {
  isSameStationaryPeriod,
  stationaryPeriodAfter,
  toStationaryPoint,
} from "./stopped-en-route";
import { VisitConsequencesService } from "./visit-consequences.service";
import type {
  EvaluationContext,
  EvaluationSession,
} from "./visit-consequences.service";
import { VisitReplayService } from "./visit-replay.service";
import type { VisitStore } from "./visit-store";
import {
  EVALUATION_PAGE_SIZE,
  nextStopIdOf,
  VisitTracks,
} from "./visit-tracks";
import { VisitWriter } from "./visit-writer.service";

export type EvaluationOutcome = {
  /** The page was full: more points may be waiting. */
  more: boolean;
  /** A milestone was recorded, so the next stop may have changed. */
  nextStopChanged: boolean;
  stats: EvaluationStats;
};

const NOTHING_EVALUATED: EvaluationOutcome = {
  more: false,
  nextStopChanged: false,
  stats: NO_STATS,
};

/**
 * Evaluates a tracking session's points against its delivery's stops and
 * the organization's company zones, and records visits (facts), then hands
 * new facts to the consequences. Work is incremental from the session's cursor, one page per transaction under the
 * delivery lock; a late upload is replayed under the never-retract rule.
 * Every write has a natural key, so a duplicated or concurrent job for the
 * same session changes nothing.
 */
@Injectable()
export class StopVisitsService {
  constructor(
    private readonly visits: StopVisitsRepository,
    private readonly tracks: VisitTracks,
    private readonly containment: ContainmentRepository,
    private readonly sessions: GeofenceSessionsRepository,
    private readonly transactions: DeliveryTransactionsService,
    private readonly consequences: VisitConsequencesService,
    private readonly writer: VisitWriter,
    private readonly replays: VisitReplayService
  ) {}

  /**
   * Evaluates the next page of the session and runs the consequences.
   */
  async evaluateNextPage(sessionId: string): Promise<EvaluationOutcome> {
    const sessionBeforeLock =
      await this.sessions.findSessionForEvaluation(sessionId);

    if (!sessionBeforeLock) {
      return NOTHING_EVALUATED;
    }

    // The callback runs only once the delivery and its sessions are locked.
    return this.transactions.withLockedDelivery(
      sessionBeforeLock.deliveryId,
      [sessionBeforeLock.driverId],
      () => this.evaluateLocked(sessionId)
    );
  }

  async findDeliveryId(sessionId: string) {
    const session = await this.sessions.findSessionForEvaluation(sessionId);

    return session?.deliveryId ?? null;
  }

  private async evaluateLocked(sessionId: string) {
    const session = await this.sessions.findSessionForEvaluation(sessionId);

    if (!session) {
      return NOTHING_EVALUATED;
    }

    const context: EvaluationContext = {
      session,
      stops: await this.visits.findStops(session.deliveryId),
    };

    const replay = this.hasPendingReplay(session)
      ? await this.replays.replay(context)
      : null;

    const page = await this.containment.findFlaggedPoints({
      sessionId,
      organizationId: session.organizationId,
      deliveryId: session.deliveryId,
      nextStopId: nextStopIdOf(context),
      afterSequence: session.cursor,
      limit: EVALUATION_PAGE_SIZE,
    });

    const evaluable = evaluablePoints(page, session.cursor, new Date());
    const facts = [...(replay?.facts ?? [])];

    let { routeOffSince } = session;
    let stationary = replay ? replay.stationary : session.stationary;
    let opened = 0;
    let newestPoint: FlaggedPoint | null = null;

    if (evaluable.length > 0) {
      const usable = usablePoints(evaluable, trackingCutoff(session));
      routeOffSince = offRouteSinceAfter(routeOffSince, usable);

      stationary = stationaryPeriodAfter(
        stationary,
        usable.map(toStationaryPoint)
      );

      newestPoint = usable.at(-1) ?? null;

      for (const { store, rules, flags } of this.tracks.all) {
        // oxlint-disable-next-line eslint/no-await-in-loop -- One transaction connection runs its queries in order.
        const openBefore = await this.watchedOpenVisits(store, context);
        const evaluation = evaluateVisits(openBefore, usable.map(flags), rules);
        opened += openedVisits(openBefore, evaluation);

        facts.push(
          // oxlint-disable-next-line eslint/no-await-in-loop -- One transaction connection runs its queries in order.
          ...(await this.writer.record(store, context, openBefore, evaluation))
        );
      }
    }

    const cursor = evaluable.at(-1)?.sequence ?? session.cursor;

    if (
      cursor !== session.cursor ||
      replay ||
      routeOffSince?.getTime() !== session.routeOffSince?.getTime() ||
      !isSameStationaryPeriod(stationary, session.stationary)
    ) {
      await this.sessions.saveProgress(sessionId, {
        cursor,
        rewindReplayed: replay !== null,
        routeOffSince,
        stationary,
        newestPoint,
      });
    }

    const { nextStopChanged } = await this.consequences.afterEvaluation(
      context,
      facts
    );

    return {
      nextStopChanged,
      more:
        page.length === EVALUATION_PAGE_SIZE &&
        evaluable.length === page.length,
      stats: statsFor({
        points: evaluable,
        replayed: replay !== null,
        opened,
        facts,
      }),
    };
  }

  /** Open visits to places still watched; the rest wait unchanged (see `VisitStore`). */
  private async watchedOpenVisits(
    store: VisitStore,
    context: EvaluationContext
  ) {
    const open = await store.findOpenVisits(context.session.id);

    const watched = await store.watchedPlaceIds(
      context,
      open.map((visit) => visit.placeId)
    );

    return open.filter((visit) => watched.has(visit.placeId));
  }

  private hasPendingReplay(session: EvaluationSession) {
    return (
      session.rewind !== null &&
      session.cursor !== null &&
      session.rewind <= session.cursor
    );
  }
}
