import { Processor } from "@nestjs/bullmq";
import { Injectable } from "@nestjs/common";

import { LoggedWorkerHost } from "@/core/queue/logged-worker-host";

import { ATTENTION_SCAN_QUEUE, AttentionNotifier } from "./attention-notifier";

/**
 * Runs the attention scan. Concurrency 1: a worker never runs two scans at
 * once, which is what the notifier's old in-process guard ensured.
 */
@Processor(ATTENTION_SCAN_QUEUE, { concurrency: 1 })
@Injectable()
export class AttentionScanProcessor extends LoggedWorkerHost {
  constructor(private readonly notifier: AttentionNotifier) {
    super();
  }

  async process() {
    await this.notifier.runOnce();
  }
}
