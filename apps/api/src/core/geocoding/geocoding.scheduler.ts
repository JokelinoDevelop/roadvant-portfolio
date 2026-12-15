import { Injectable, Logger } from "@nestjs/common";

import { env } from "@/env";

import { GeocodingQueue } from "./geocoding.queue";
import type { GeocodingTarget } from "./geocoding.queue";

/** Queues lookups for records whose write has committed. */
@Injectable()
export class GeocodingScheduler {
  private readonly logger = new Logger(GeocodingScheduler.name);

  constructor(private readonly queue: GeocodingQueue) {}

  /**
   * Call only after the write committed. Never throws, because the write
   * already succeeded and the worker's reconciliation retries anything left
   * pending.
   */
  async schedule(target: GeocodingTarget, ids: readonly string[]) {
    if (!env.STOP_GEOCODING_ENABLED) {
      return;
    }

    const results = await Promise.allSettled(
      ids.map((id) => this.queue.enqueue(target, id))
    );

    for (const [index, outcome] of results.entries()) {
      if (outcome.status === "rejected") {
        this.logger.warn(
          `Could not enqueue geocoding for ${target} ${ids[index]}`,
          outcome.reason instanceof Error ? outcome.reason.stack : undefined
        );
      }
    }
  }
}
