import { Processor } from "@nestjs/bullmq";
import { Injectable, Logger } from "@nestjs/common";

import { LoggedWorkerHost } from "@/core/queue/logged-worker-host";

import { TRACKING_RETENTION_QUEUE } from "./tracking-retention.queue";
import { TrackingRetentionService } from "./tracking-retention.service";

/**
 * Batches per run. A run is bounded so a large backlog drains over several
 * days instead of one long job; the oldest routes always go first.
 */
const MAX_BATCHES_PER_RUN = 40;

/** Purges routes past retention, batch by batch, up to the per-run bound. */
@Processor(TRACKING_RETENTION_QUEUE, { concurrency: 1 })
@Injectable()
export class TrackingRetentionProcessor extends LoggedWorkerHost {
  private readonly logger = new Logger(TrackingRetentionProcessor.name);

  constructor(private readonly retention: TrackingRetentionService) {
    super();
  }

  async process() {
    const failedIds = new Set<string>();

    const total = await this.purgeAll(
      new Date(),
      failedIds,
      MAX_BATCHES_PER_RUN
    );

    if (total > 0) {
      this.logger.log(
        `Purged recorded routes of ${total - failedIds.size} closed deliveries; ${failedIds.size} failed`
      );
    }
  }

  /** Returns how many deliveries the run looked at, failed ones included. */
  private async purgeAll(
    now: Date,
    failedIds: Set<string>,
    batchesLeft: number,
    seenSoFar = 0
  ): Promise<number> {
    if (batchesLeft === 0) {
      return seenSoFar;
    }

    const seen = await this.retention.purgeBatch(now, failedIds);

    return seen === 0
      ? seenSoFar
      : this.purgeAll(now, failedIds, batchesLeft - 1, seenSoFar + seen);
  }
}
