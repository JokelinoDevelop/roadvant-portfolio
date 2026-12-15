import { Processor } from "@nestjs/bullmq";
import { Injectable } from "@nestjs/common";
import type { Job } from "bullmq";

import { LoggedWorkerHost } from "@/core/queue/logged-worker-host";

import type { AccountErasureJob } from "./account-deletion.queue";
import { ACCOUNT_DELETION_QUEUE } from "./account-deletion.queue";
import {
  ACCOUNT_DELETION_RECONCILE_JOB,
  AccountDeletionReconciler,
} from "./account-deletion.reconciler";
import { AccountDeletionService } from "./account-deletion.service";

/** Erases accounts by id; a failure is retried, then the reconciler requeues it. */
@Processor(ACCOUNT_DELETION_QUEUE, { concurrency: 1 })
@Injectable()
export class AccountDeletionProcessor extends LoggedWorkerHost {
  constructor(
    private readonly accountDeletion: AccountDeletionService,
    private readonly reconciler: AccountDeletionReconciler
  ) {
    super();
  }

  async process(job: Job<AccountErasureJob>) {
    if (job.name === ACCOUNT_DELETION_RECONCILE_JOB) {
      await this.reconciler.runOnce();

      return;
    }

    await this.accountDeletion.eraseAccount(job.data.userId);
  }
}
