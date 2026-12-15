import { Injectable, Logger } from "@nestjs/common";
import type { OnApplicationBootstrap } from "@nestjs/common";

import { OrganizationExportQueue } from "./organization-export.queue";
import { OrganizationExportRepository } from "./organization-export.repository";

/**
 * Requeues exports still pending at startup (a lost job, Redis down when it
 * was queued). Building is idempotent, so a duplicate does no harm.
 */
@Injectable()
export class OrganizationExportReconciler implements OnApplicationBootstrap {
  private readonly logger = new Logger(OrganizationExportReconciler.name);

  constructor(
    private readonly exports: OrganizationExportRepository,
    private readonly queue: OrganizationExportQueue
  ) {}

  async onApplicationBootstrap() {
    try {
      const pendingIds = await this.exports.findPendingIds();

      await Promise.all(pendingIds.map((id) => this.queue.enqueueBuild(id)));
    } catch (error) {
      this.logger.error(
        "Requeueing pending exports failed",
        error instanceof Error ? error.stack : undefined
      );
    }
  }
}
