import { InjectQueue, Processor } from "@nestjs/bullmq";
import { Injectable, Logger } from "@nestjs/common";
import type { OnApplicationBootstrap } from "@nestjs/common";
import { OutboxDeadLetters, OutboxInbox } from "@nestjs/outbox";
import type { Queue } from "bullmq";

import { LoggedWorkerHost } from "@/core/queue/logged-worker-host";
import { scheduleRecurringJob } from "@/core/queue/recurring-job";

export const OUTBOX_MAINTENANCE_QUEUE = "outbox-maintenance";

const PRUNE_JOB = "prune";

const SCHEDULER_ID = "outbox-maintenance-daily";

const DAY_MS = 24 * 60 * 60_000;

/** Inbox records outlive any redelivery by far; dead letters stay two weeks. */
const INBOX_RETENTION = "30d";
const DEAD_LETTER_RETENTION_MS = 14 * DAY_MS;

/**
 * Registers the daily outbox clean-up. The package never prunes the inbox or
 * the dead letters on its own.
 */
@Injectable()
export class OutboxMaintenanceScheduler implements OnApplicationBootstrap {
  private readonly logger = new Logger(OutboxMaintenanceScheduler.name);

  constructor(
    @InjectQueue(OUTBOX_MAINTENANCE_QUEUE) private readonly bullQueue: Queue
  ) {}

  async onApplicationBootstrap() {
    try {
      await scheduleRecurringJob(this.bullQueue, {
        schedulerId: SCHEDULER_ID,
        jobName: PRUNE_JOB,
        everyMs: DAY_MS,
        runAtStartup: false,
      });
    } catch (error) {
      // Startup must not fail on Redis; the next start registers it again.
      this.logger.error(
        "Could not schedule outbox maintenance",
        error instanceof Error ? error.stack : undefined
      );
    }
  }
}

/** Prunes old inbox records and dead letters. */
@Processor(OUTBOX_MAINTENANCE_QUEUE, { concurrency: 1 })
@Injectable()
export class OutboxMaintenanceProcessor extends LoggedWorkerHost {
  private readonly logger = new Logger(OutboxMaintenanceProcessor.name);

  constructor(
    private readonly inbox: OutboxInbox,
    private readonly deadLetters: OutboxDeadLetters
  ) {
    super();
  }

  async process() {
    const pruned = await this.inbox.prune(INBOX_RETENTION);

    const purged = await this.deadLetters.purge({
      failedBefore: new Date(Date.now() - DEAD_LETTER_RETENTION_MS),
    });

    this.logger.log(
      `Pruned ${pruned} outbox inbox records and ${purged} dead letters`
    );
  }
}
