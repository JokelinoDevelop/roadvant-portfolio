import { Processor } from "@nestjs/bullmq";
import { Injectable, Logger } from "@nestjs/common";

import { LoggedWorkerHost } from "@/core/queue/logged-worker-host";

import { DOCUMENT_CLEANUP_QUEUE } from "./document-cleanup.queue";
import { DocumentCleanupService } from "./document-cleanup.service";

/** Drains purgeable documents batch by batch until none are left. */
@Processor(DOCUMENT_CLEANUP_QUEUE, { concurrency: 1 })
@Injectable()
export class DocumentCleanupProcessor extends LoggedWorkerHost {
  private readonly logger = new Logger(DocumentCleanupProcessor.name);

  constructor(private readonly cleanup: DocumentCleanupService) {
    super();
  }

  async process() {
    const total = await this.purgeAll(new Date());

    if (total > 0) {
      this.logger.log(`Purged ${total} delivery documents`);
    }
  }

  /** One batch at a time, each in its own transaction, until none are left. */
  private async purgeAll(now: Date, purgedSoFar = 0): Promise<number> {
    const purged = await this.cleanup.purgeBatch(now);

    return purged === 0
      ? purgedSoFar
      : this.purgeAll(now, purgedSoFar + purged);
  }
}
