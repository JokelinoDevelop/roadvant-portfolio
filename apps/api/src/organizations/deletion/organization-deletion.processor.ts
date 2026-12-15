import { Processor } from "@nestjs/bullmq";
import { Injectable } from "@nestjs/common";
import type { Job } from "bullmq";
import { z } from "zod";

import { LoggedWorkerHost } from "@/core/queue/logged-worker-host";

import {
  ERASE_ORGANIZATION_JOB,
  ORGANIZATION_DELETION_QUEUE,
  SWEEP_DELETIONS_JOB,
} from "./organization-deletion.queue";
import type { OrganizationDeletionJob } from "./organization-deletion.queue";
import { OrganizationDeletionService } from "./organization-deletion.service";

const eraseJobSchema = z.object({ organizationId: z.uuid() });

@Processor(ORGANIZATION_DELETION_QUEUE, { concurrency: 1 })
@Injectable()
export class OrganizationDeletionProcessor extends LoggedWorkerHost {
  constructor(private readonly deletion: OrganizationDeletionService) {
    super();
  }

  async process(job: Job<OrganizationDeletionJob>) {
    if (job.name === SWEEP_DELETIONS_JOB) {
      await this.deletion.sweep(new Date());

      return;
    }

    if (job.name !== ERASE_ORGANIZATION_JOB) {
      throw new Error(`Unknown organization deletion job ${job.name}`);
    }

    await this.deletion.erase(eraseJobSchema.parse(job.data).organizationId);
  }
}
