import { InjectQueue } from "@nestjs/bullmq";
import { Injectable, Logger } from "@nestjs/common";
import type { Queue } from "bullmq";

import { GeofenceSessionsRepository } from "./geofence-sessions.repository";

export const GEOFENCE_EVALUATION_QUEUE = "geofence-evaluation";

export const GEOFENCE_EVALUATION_JOB = "evaluate";

const GEOFENCE_EVALUATION_ATTEMPTS = 3;

const GEOFENCE_EVALUATION_BACKOFF_MS = 5000;

export type GeofenceEvaluationJob = { sessionId: string };

/**
 * Queues geofence evaluation per tracking session. Separate from the routing
 * queue, so evaluation never waits behind the routing provider's rate limit.
 * One job per session at a time: uploads arriving while a job waits coalesce
 * into it, and one arriving while it runs leaves exactly one follow-up.
 * Scheduling never throws (the reconciler re-queues whatever is missed).
 */
@Injectable()
export class GeofenceEvaluationQueue {
  private readonly logger = new Logger(GeofenceEvaluationQueue.name);

  constructor(
    @InjectQueue(GEOFENCE_EVALUATION_QUEUE) private readonly bullQueue: Queue,
    private readonly sessions: GeofenceSessionsRepository
  ) {}

  private async enqueueSession(sessionId: string) {
    await this.bullQueue.add(
      GEOFENCE_EVALUATION_JOB,
      { sessionId } satisfies GeofenceEvaluationJob,
      {
        attempts: GEOFENCE_EVALUATION_ATTEMPTS,
        backoff: {
          type: "exponential",
          delay: GEOFENCE_EVALUATION_BACKOFF_MS,
        },
        deduplication: {
          id: `geofence:${sessionId}`,
          keepLastIfActive: true,
        },
        removeOnComplete: true,
        removeOnFail: true,
      }
    );
  }

  /** Call after new points of the session have committed; never throws. */
  async scheduleSession(sessionId: string) {
    try {
      await this.enqueueSession(sessionId);
    } catch (error) {
      this.logger.warn(
        `Could not schedule geofence evaluation for session ${sessionId}`,
        error instanceof Error ? error.stack : undefined
      );
    }
  }

  /**
   * Call after a change to the candidate shapes or the next stop has
   * committed (a stop-plan or arrival-area edit, a geocoding result, an
   * arrival or departure recorded by a person): marks a replay from the
   * latest departure and queues the delivery's sessions. Throws when it
   * cannot, so the outbox retries.
   */
  async enqueueAfterStopChange(deliveryId: string) {
    const replayed =
      await this.sessions.markReplayAfterLatestDeparture(deliveryId);

    const open = await this.sessions.findOpenSessionIds(deliveryId);

    await Promise.all(
      [...new Set([...replayed, ...open])].map((sessionId) =>
        this.enqueueSession(sessionId)
      )
    );
  }

  /** As `enqueueAfterStopChange`, but never throws (worker callers). */
  async scheduleAfterStopChange(deliveryId: string) {
    try {
      await this.enqueueAfterStopChange(deliveryId);
    } catch (error) {
      this.logger.warn(
        `Could not schedule geofence replay for delivery ${deliveryId}`,
        error instanceof Error ? error.stack : undefined
      );
    }
  }
}
