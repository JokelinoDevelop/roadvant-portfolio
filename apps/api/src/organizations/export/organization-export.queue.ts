import { InjectQueue } from "@nestjs/bullmq";
import { Injectable, Logger } from "@nestjs/common";
import type { OnApplicationBootstrap } from "@nestjs/common";
import type { Queue } from "bullmq";

import { runsWorkers } from "@/core/queue/worker-providers";

export const ORGANIZATION_EXPORT_QUEUE = "organization-export";

export const BUILD_EXPORT_JOB = "build";

export const PURGE_EXPIRED_EXPORTS_JOB = "purge-expired";

export const BUILD_EXPORT_ATTEMPTS = 3;

const SCHEDULER_ID = "organization-export-purge-hourly";

const PURGE_INTERVAL_MS = 60 * 60_000;

export type OrganizationExportJob =
  | { exportId: string }
  | Record<string, never>;

/** Builds exports by id and purges expired ones every hour. */
@Injectable()
export class OrganizationExportQueue implements OnApplicationBootstrap {
  private readonly logger = new Logger(OrganizationExportQueue.name);

  constructor(
    @InjectQueue(ORGANIZATION_EXPORT_QUEUE)
    private readonly bullQueue: Queue<OrganizationExportJob>
  ) {}

  async onApplicationBootstrap() {
    // Producers are in every process; the schedule belongs to the workers.
    if (!runsWorkers()) {
      return;
    }

    try {
      await this.bullQueue.upsertJobScheduler(
        SCHEDULER_ID,
        { every: PURGE_INTERVAL_MS },
        {
          name: PURGE_EXPIRED_EXPORTS_JOB,
          opts: { removeOnComplete: true, removeOnFail: 100 },
        }
      );
    } catch (error) {
      // Startup must not fail on Redis; the next start registers it again.
      this.logger.error(
        "Could not schedule export purge",
        error instanceof Error ? error.stack : undefined
      );
    }
  }

  /** One job per export; queueing it again while it waits is ignored. */
  async enqueueBuild(exportId: string) {
    await this.bullQueue.add(
      BUILD_EXPORT_JOB,
      { exportId },
      {
        jobId: `build-${exportId}`,
        attempts: BUILD_EXPORT_ATTEMPTS,
        backoff: { type: "exponential", delay: 30_000 },
        removeOnComplete: true,
        removeOnFail: true,
      }
    );
  }
}
