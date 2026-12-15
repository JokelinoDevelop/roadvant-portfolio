import { BullModule } from "@nestjs/bullmq";
import { Module } from "@nestjs/common";

import { GeocodingClient } from "./geocoding.client";
import { GEOCODING_QUEUE, GeocodingQueue } from "./geocoding.queue";
import { GeocodingScheduler } from "./geocoding.scheduler";

/**
 * The geocoding service client and its single, rate-limited queue. Slices
 * that own geocoded tables schedule lookups here; the geocoding worker
 * module processes them.
 */
@Module({
  imports: [BullModule.registerQueue({ name: GEOCODING_QUEUE })],
  providers: [GeocodingClient, GeocodingQueue, GeocodingScheduler],
  exports: [GeocodingClient, GeocodingScheduler],
})
export class GeocodingModule {}
