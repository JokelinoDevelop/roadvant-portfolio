import { Processor } from "@nestjs/bullmq";
import { Injectable, Logger } from "@nestjs/common";
import type { Job } from "bullmq";

import { LoggedWorkerHost } from "@/core/queue/logged-worker-host";

import { RemainingDistanceQueue } from "../routing/remaining-distance.queue";
import { addStats, NO_STATS } from "./evaluation-stats";
import type { EvaluationStats } from "./evaluation-stats";
import {
  GEOFENCE_EVALUATION_QUEUE,
  GeofenceEvaluationQueue,
} from "./geofence-evaluation.queue";
import type { GeofenceEvaluationJob } from "./geofence-evaluation.queue";
import {
  GEOFENCE_EVALUATION_RECONCILE_JOB,
  GeofenceEvaluationReconciler,
} from "./geofence-evaluation.reconciler";
import { StopVisitsService } from "./stop-visits.service";

/** Pages one job evaluates before handing the session to a fresh job. */
const MAX_PAGES_PER_JOB = 20;

/**
 * Evaluates a session's waiting points page by page. Sessions run in
 * parallel; one session never does (queue deduplication, delivery lock).
 */
@Processor(GEOFENCE_EVALUATION_QUEUE, { concurrency: 4 })
@Injectable()
export class GeofenceEvaluationProcessor extends LoggedWorkerHost {
  private readonly logger = new Logger(GeofenceEvaluationProcessor.name);

  constructor(
    private readonly visits: StopVisitsService,
    private readonly queue: GeofenceEvaluationQueue,
    private readonly remainingDistance: RemainingDistanceQueue,
    private readonly reconciler: GeofenceEvaluationReconciler
  ) {
    super();
  }

  async process(job: Job<GeofenceEvaluationJob>) {
    if (job.name === GEOFENCE_EVALUATION_RECONCILE_JOB) {
      await this.reconciler.reconcile();

      return;
    }

    let nextStopChanged = false;
    let more = true;
    let pages = 0;
    let stats = NO_STATS;

    for (; more && pages < MAX_PAGES_PER_JOB; pages += 1) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- Pages of one session are evaluated in order.
      const outcome = await this.visits.evaluateNextPage(job.data.sessionId);
      ({ more } = outcome);
      nextStopChanged ||= outcome.nextStopChanged;
      stats = addStats(stats, outcome.stats);
    }

    this.logEvaluation(job.data.sessionId, pages, stats);

    if (nextStopChanged) {
      const deliveryId = await this.visits.findDeliveryId(job.data.sessionId);

      // After commit: a detected milestone moves the next stop and its ETA.
      if (deliveryId) {
        await this.remainingDistance.scheduleAfterNextStopChange(deliveryId);
      }
    }

    if (more) {
      // A long backlog (a phone back online) yields to other sessions.
      await this.queue.scheduleSession(job.data.sessionId);
    }
  }

  /** Counts and lag only: no positions or names leave the engine in logs. */
  private logEvaluation(
    sessionId: string,
    pages: number,
    stats: EvaluationStats
  ) {
    if (stats.points === 0 && stats.replays === 0) {
      return;
    }

    const lagMs = stats.oldestReceivedAt
      ? Date.now() - stats.oldestReceivedAt.getTime()
      : 0;

    this.logger.debug(
      `Evaluated session ${sessionId}: pages=${pages} points=${stats.points} lagMs=${lagMs} replays=${stats.replays} opened=${stats.opened} confirmed=${stats.confirmed} closed=${stats.closed}`
    );
  }
}
