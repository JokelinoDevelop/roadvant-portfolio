import { InjectQueue } from "@nestjs/bullmq";
import { Injectable, Logger } from "@nestjs/common";
import type { OnApplicationBootstrap } from "@nestjs/common";
import type { Queue } from "bullmq";

import { runsWorkers } from "@/core/queue/worker-providers";

export const ORGANIZATION_DELETION_QUEUE = "organization-deletion";

export const ERASE_ORGANIZATION_JOB = "erase";

export const SWEEP_DELETIONS_JOB = "sweep";

/** How often due deletions are queued and reminders sent. */
export const SWEEP_INTERVAL_MS = 60 * 60_000;

const SCHEDULER_ID = "organization-deletion-sweep-hourly";

export type OrganizationDeletionJob =
  | { organizationId: string }
  | Record<string, never>;

/**
 * Erases organizations by id, and every hour sweeps for deletions that are
 * due (which also finishes any interrupted erasure) and sends reminders.
 */
@Injectable()
export class OrganizationDeletionQueue implements OnApplicationBootstrap {
  private readonly logger = new Logger(OrganizationDeletionQueue.name);

  constructor(
    @InjectQueue(ORGANIZATION_DELETION_QUEUE)
    private readonly bullQueue: Queue<OrganizationDeletionJob>
  ) {}

  async onApplicationBootstrap() {
    // Producers are in every process; the schedule belongs to the workers.
    if (!runsWorkers()) {
      return;
    }

    try {
      await this.bullQueue.upsertJobScheduler(
        SCHEDULER_ID,
        { every: SWEEP_INTERVAL_MS },
        {
          name: SWEEP_DELETIONS_JOB,
          opts: { removeOnComplete: true, removeOnFail: 100 },
        }
      );
    } catch (error) {
      // Startup must not fail on Redis; the next start registers it again.
      this.logger.error(
        "Could not schedule the organization deletion sweep",
        error instanceof Error ? error.stack : undefined
      );
    }
  }

  /** One job per organization; queueing it again while it waits is ignored. */
  async enqueueErasure(organizationId: string) {
    await this.bullQueue.add(
      ERASE_ORGANIZATION_JOB,
      { organizationId },
      {
        jobId: `erase-${organizationId}`,
        attempts: 5,
        backoff: { type: "exponential", delay: 60_000 },
        removeOnComplete: true,
        removeOnFail: true,
      }
    );
  }
}
