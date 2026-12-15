import { InjectQueue } from "@nestjs/bullmq";
import { Injectable } from "@nestjs/common";
import type { Queue } from "bullmq";

export const GEOCODING_QUEUE = "geocoding";

export const GEOCODING_JOB = "geocode";

export const GEOCODING_ATTEMPTS = 3;

export const GEOCODING_BACKOFF_MS = 60_000;

/** Public Nominatim allows at most one request per second across the whole app. */
export const GEOCODING_MIN_INTERVAL_MS = 1100;

/** What a geocoding job resolves: one stop, customer location or roster driver's home base. */
export type GeocodingTarget =
  | "stop"
  | "customer_location"
  | "roster_driver_home";

export type GeocodingJobData = { target: GeocodingTarget; id: string };

/**
 * The one geocoding queue. Every geocoded table shares it so its rate
 * limit holds for every lookup the app makes.
 */
@Injectable()
export class GeocodingQueue {
  constructor(
    @InjectQueue(GEOCODING_QUEUE) private readonly bullQueue: Queue
  ) {}

  /** Idempotent per record: one with a waiting or retrying job is not queued twice. */
  async enqueue(target: GeocodingTarget, id: string) {
    const data: GeocodingJobData = { target, id };

    await this.bullQueue.add(GEOCODING_JOB, data, {
      // BullMQ rejects custom ids containing ":", its key separator.
      jobId: `${target}-${id}`,
      attempts: GEOCODING_ATTEMPTS,
      backoff: { type: "exponential", delay: GEOCODING_BACKOFF_MS },
      removeOnComplete: true,
      removeOnFail: true,
    });
  }
}
