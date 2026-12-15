import { Processor } from "@nestjs/bullmq";
import { Injectable } from "@nestjs/common";
import type { Job } from "bullmq";
import { z } from "zod";

import { LoggedWorkerHost } from "@/core/queue/logged-worker-host";

import {
  BUILD_EXPORT_ATTEMPTS,
  BUILD_EXPORT_JOB,
  ORGANIZATION_EXPORT_QUEUE,
  PURGE_EXPIRED_EXPORTS_JOB,
} from "./organization-export.queue";
import type { OrganizationExportJob } from "./organization-export.queue";
import { OrganizationExportService } from "./organization-export.service";

const buildJobSchema = z.object({ exportId: z.uuid() });

@Processor(ORGANIZATION_EXPORT_QUEUE, { concurrency: 1 })
@Injectable()
export class OrganizationExportProcessor extends LoggedWorkerHost {
  constructor(private readonly exports: OrganizationExportService) {
    super();
  }

  async process(job: Job<OrganizationExportJob>) {
    if (job.name === PURGE_EXPIRED_EXPORTS_JOB) {
      await this.exports.purgeExpired(new Date());

      return;
    }

    if (job.name !== BUILD_EXPORT_JOB) {
      throw new Error(`Unknown export job ${job.name}`);
    }

    const { exportId } = buildJobSchema.parse(job.data);

    try {
      await this.exports.build(exportId);
    } catch (error) {
      // The last attempt marks the export failed so the owner can retry.
      if (job.attemptsMade + 1 >= BUILD_EXPORT_ATTEMPTS) {
        await this.exports.markFailed(exportId);
      }

      throw error;
    }
  }
}
