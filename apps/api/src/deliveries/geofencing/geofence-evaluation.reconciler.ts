import { InjectQueue } from "@nestjs/bullmq";
import { Injectable, Logger } from "@nestjs/common";
import type { OnApplicationBootstrap } from "@nestjs/common";
import type { Queue } from "bullmq";

import { scheduleRecurringJob } from "@/core/queue/recurring-job";

import {
  GeofenceEvaluationQueue,
  GEOFENCE_EVALUATION_QUEUE,
} from "./geofence-evaluation.queue";
import { GeofenceSessionsRepository } from "./geofence-sessions.repository";

const RECONCILE_INTERVAL_MS = 60_000;

/** The reconcile job on the feature queue, run every interval by its processor. */
export const GEOFENCE_EVALUATION_RECONCILE_JOB = "reconcile";

const SCHEDULER_ID = "geofence-evaluation-reconcile";

/** At most this many sessions are re-queued per pass. */
const RECONCILE_BATCH_SIZE = 200;

/** Ended sessions still receive late uploads for a while. */
const ENDED_SESSION_WINDOW_MS = 24 * 60 * 60_000;

/**
 * Re-queues sessions whose points are ahead of their evaluation cursor or
 * whose replay is pending, so a lost job (Redis outage, crash) or a sequence
 * gap that waited out its grace period never strands a session. Jobs are
 * idempotent and deduplicated, so re-queuing a busy session is harmless.
 */
@Injectable()
export class GeofenceEvaluationReconciler implements OnApplicationBootstrap {
  private readonly logger = new Logger(GeofenceEvaluationReconciler.name);

  constructor(
    @InjectQueue(GEOFENCE_EVALUATION_QUEUE) private readonly bullQueue: Queue,
    private readonly sessions: GeofenceSessionsRepository,
    private readonly queue: GeofenceEvaluationQueue
  ) {}

  /**
   * Registers the recurring reconcile job (worker processes only, through
   * `workerProviders`). The queue's processor calls `reconcile`.
   */
  async onApplicationBootstrap() {
    try {
      await scheduleRecurringJob(this.bullQueue, {
        schedulerId: SCHEDULER_ID,
        jobName: GEOFENCE_EVALUATION_RECONCILE_JOB,
        everyMs: RECONCILE_INTERVAL_MS,
        runAtStartup: false,
      });
    } catch (error) {
      // Startup must not fail on Redis; the next start registers it again.
      this.logger.error(
        "Could not schedule geofence-evaluation-reconcile",
        error instanceof Error ? error.stack : undefined
      );
    }
  }

  async reconcile() {
    try {
      const sessionIds = await this.sessions.findSessionsBehind(
        ENDED_SESSION_WINDOW_MS,
        RECONCILE_BATCH_SIZE
      );

      await Promise.all(
        sessionIds.map((sessionId) => this.queue.scheduleSession(sessionId))
      );

      if (sessionIds.length > 0) {
        this.logger.debug(
          `Re-enqueued ${sessionIds.length} sessions behind on evaluation`
        );
      }
    } catch (error) {
      this.logger.error("Geofence evaluation reconciliation failed", error);
    }
  }
}
