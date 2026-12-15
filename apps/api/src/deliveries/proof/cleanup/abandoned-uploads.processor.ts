import { Processor } from "@nestjs/bullmq";
import { Injectable, Logger } from "@nestjs/common";

import { LoggedWorkerHost } from "@/core/queue/logged-worker-host";

import { ABANDONED_UPLOADS_QUEUE } from "./abandoned-uploads.queue";
import { AbandonedUploadsService } from "./abandoned-uploads.service";

/** Drains abandoned uploads batch by batch until none are left. */
@Processor(ABANDONED_UPLOADS_QUEUE, { concurrency: 1 })
@Injectable()
export class AbandonedUploadsProcessor extends LoggedWorkerHost {
  private readonly logger = new Logger(AbandonedUploadsProcessor.name);

  constructor(private readonly abandonedUploads: AbandonedUploadsService) {
    super();
  }

  async process() {
    const total = await this.deleteAll(new Date());

    if (total > 0) {
      this.logger.log(`Deleted ${total} abandoned proof uploads`);
    }
  }

  /** One batch at a time, each in its own transaction, until none are left. */
  private async deleteAll(now: Date, deletedSoFar = 0): Promise<number> {
    const deleted = await this.abandonedUploads.deleteBatch(now);

    return deleted === 0
      ? deletedSoFar
      : this.deleteAll(now, deletedSoFar + deleted);
  }
}
