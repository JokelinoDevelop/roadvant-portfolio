import { Injectable } from "@nestjs/common";

import { GEOFENCE_THRESHOLDS } from "@/geofences/geofence.thresholds";

import { trackingCutoff } from "../tracking/tracking-time";
import { ContainmentRepository } from "./containment.repository";
import { evaluateVisits, usablePoints } from "./geofence-evaluator";
import type { VisitEvaluation } from "./geofence-evaluator";
import { GeofenceSessionsRepository } from "./geofence-sessions.repository";
import { stationaryPeriodAfter, toStationaryPoint } from "./stopped-en-route";
import type { StationaryPeriod } from "./stopped-en-route";
import type {
  EvaluationContext,
  VisitFact,
} from "./visit-consequences.service";
import { mergeReplay } from "./visit-replay";
import {
  EVALUATION_PAGE_SIZE,
  nextStopIdOf,
  VisitTracks,
} from "./visit-tracks";
import type { VisitTrack } from "./visit-tracks";
import { VisitWriter } from "./visit-writer.service";

/** A replay starts this long before the late point, so a visit around it is seen whole. */
const REPLAY_LOOKBACK_MS =
  GEOFENCE_THRESHOLDS.arrivalDwellMs + GEOFENCE_THRESHOLDS.exitConfirmationMs;

type ReplayedWindow = {
  /** Every track's evaluation of the window, in track order. */
  visits: VisitEvaluation[];
  /** The stationary stretch at the cursor, recomputed with the late points. */
  stationary: StationaryPeriod | null;
};

/**
 * Late points (a rewind below the cursor) re-evaluated under the
 * never-retract rule. Runs inside the evaluator's transaction.
 */
@Injectable()
export class VisitReplayService {
  constructor(
    private readonly tracks: VisitTracks,
    private readonly containment: ContainmentRepository,
    private readonly sessions: GeofenceSessionsRepository,
    private readonly writer: VisitWriter
  ) {}

  /**
   * Re-evaluates the window from just before the rewind marker up to the
   * cursor and merges it into the stored visits without retracting any:
   * closed visits stay, open ones may be corrected, missed ones are added.
   * Also recomputes the stationary stretch, which late points can extend
   * back or break.
   */
  async replay(context: EvaluationContext): Promise<{
    facts: VisitFact[];
    stationary: StationaryPeriod | null;
  }> {
    const { session } = context;

    const rewindAt =
      session.rewind === null
        ? null
        : await this.sessions.findCaptureTime(session.id, session.rewind);

    if (!rewindAt || session.cursor === null) {
      return { facts: [], stationary: session.stationary };
    }

    const windowStartAt = new Date(rewindAt.getTime() - REPLAY_LOOKBACK_MS);

    const firstSequence =
      (await this.sessions.findFirstSequenceFrom(session.id, windowStartAt)) ??
      session.rewind ??
      session.cursor;

    const replayed = await this.evaluateWindow(context, {
      visitsFromSequence: firstSequence,
      stationaryFromSequence: await this.stationaryReplayStart(
        context,
        windowStartAt,
        firstSequence
      ),
      throughSequence: session.cursor,
    });

    const facts: VisitFact[] = [];

    for (const [index, track] of this.tracks.all.entries()) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- One transaction connection runs its queries in order.
      const trackFacts = await this.mergeTrackReplay(
        context,
        track,
        windowStartAt,
        replayed.visits[index] ?? { open: [], closed: [], discarded: [] }
      );

      facts.push(...trackFacts);
    }

    return { facts, stationary: replayed.stationary };
  }

  /**
   * Where the stretch must be recomputed from: its stored start when that is
   * earlier than the visit window, since late points inside a stretch keep
   * its start. Otherwise the window's start: a stretch through the late
   * points that began earlier would already be the stored one.
   */
  private async stationaryReplayStart(
    { session }: EvaluationContext,
    windowStartAt: Date,
    visitsFromSequence: number
  ) {
    const storedSince = session.stationary?.since;

    if (!storedSince || storedSince >= windowStartAt) {
      return visitsFromSequence;
    }

    const storedFirstSequence = await this.sessions.findFirstSequenceFrom(
      session.id,
      storedSince
    );

    return Math.min(
      storedFirstSequence ?? visitsFromSequence,
      visitsFromSequence
    );
  }

  private async mergeTrackReplay(
    context: EvaluationContext,
    { store }: VisitTrack,
    windowStartAt: Date,
    replayed: VisitEvaluation
  ) {
    const stored = await store.findVisitsSince(
      context.session.id,
      windowStartAt
    );

    const merge = mergeReplay(stored, replayed);
    const facts: VisitFact[] = [];

    for (const correction of merge.corrections) {
      const { id, ...fields } = correction;
      // oxlint-disable-next-line eslint/no-await-in-loop -- One transaction connection runs its queries in order.
      await store.updateOpenVisit(id, fields);

      const before = stored.find((visit) => visit.id === id);

      // Late points can confirm a visit; that is a new fact like any other.
      if (before && !before.confirmedAt && correction.confirmedAt) {
        facts.push({
          place: store.place,
          kind: "confirmed",
          visitId: id,
          placeId: before.placeId,
          enteredAt: correction.enteredAt,
          confirmedAt: correction.confirmedAt,
        });
      }
    }

    for (const visit of merge.missedClosed) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- One transaction connection runs its queries in order.
      facts.push(...(await this.writer.recordClosed(store, context, visit)));
    }

    for (const visit of merge.missedOpen) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- One transaction connection runs its queries in order.
      facts.push(...(await this.writer.recordOpen(store, context, visit)));
    }

    return facts;
  }

  /**
   * Runs every track's rules over a sequence window from scratch, page by
   * page in memory, and the stationary rule over a window that may start
   * earlier.
   */
  private async evaluateWindow(
    context: EvaluationContext,
    window: {
      visitsFromSequence: number;
      stationaryFromSequence: number;
      throughSequence: number;
    }
  ): Promise<ReplayedWindow> {
    const { visitsFromSequence, stationaryFromSequence, throughSequence } =
      window;

    const results: VisitEvaluation[] = this.tracks.all.map(() => ({
      open: [],
      closed: [],
      discarded: [],
    }));

    let stationary: StationaryPeriod | null = null;
    let after = Math.min(visitsFromSequence, stationaryFromSequence) - 1;

    for (;;) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- Pages are read in order; each depends on the last.
      const page = await this.containment.findFlaggedPoints({
        sessionId: context.session.id,
        organizationId: context.session.organizationId,
        deliveryId: context.session.deliveryId,
        nextStopId: nextStopIdOf(context),
        afterSequence: after,
        throughSequence,
        limit: EVALUATION_PAGE_SIZE,
      });

      const usable = usablePoints(page, trackingCutoff(context.session));

      stationary = stationaryPeriodAfter(
        stationary,
        usable.map(toStationaryPoint)
      );

      const inVisitWindow = usable.filter(
        (point) => point.sequence >= visitsFromSequence
      );

      for (const [index, { rules, flags }] of this.tracks.all.entries()) {
        const result = results[index];

        if (result) {
          const step = evaluateVisits(
            result.open,
            inVisitWindow.map(flags),
            rules
          );

          result.open = step.open;
          result.closed.push(...step.closed);
        }
      }

      const last = page.at(-1);

      if (!last || page.length < EVALUATION_PAGE_SIZE) {
        return { visits: results, stationary };
      }

      after = last.sequence;
    }
  }
}
