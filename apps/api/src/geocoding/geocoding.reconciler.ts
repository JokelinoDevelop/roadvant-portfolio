import { InjectQueue } from "@nestjs/bullmq";
import { Injectable, Logger } from "@nestjs/common";
import type { OnApplicationBootstrap } from "@nestjs/common";
import type { Queue } from "bullmq";

import { GEOCODING_QUEUE } from "@/core/geocoding/geocoding.queue";
import { GeocodingScheduler } from "@/core/geocoding/geocoding.scheduler";
import {
  scheduleRecurringJob,
  unscheduleRecurringJob,
} from "@/core/queue/recurring-job";
import { CustomerLocationGeocodingService } from "@/customers/locations/customer-location-geocoding.service";
import { StopGeocodingService } from "@/deliveries/geocoding/stop-geocoding.service";
import { env } from "@/env";
import { RosterDriverHomeGeocodingService } from "@/roster-drivers/home-base/roster-driver-home-geocoding.service";

const RECONCILE_INTERVAL_MS = 5 * 60_000;

/** The reconcile job on the feature queue, run every interval by its processor. */
export const GEOCODING_RECONCILE_JOB = "reconcile";

const SCHEDULER_ID = "geocoding-reconcile";
const RECONCILE_BATCH_SIZE = 100;

/**
 * Periodically queues pending stops, customer locations and home bases that their write
 * could not queue (Redis outage, crash, an address edited while its previous
 * lookup was running, the initial backfill).
 */
@Injectable()
export class GeocodingReconciler implements OnApplicationBootstrap {
  private readonly logger = new Logger(GeocodingReconciler.name);

  constructor(
    @InjectQueue(GEOCODING_QUEUE) private readonly bullQueue: Queue,
    private readonly scheduler: GeocodingScheduler,
    private readonly stops: StopGeocodingService,
    private readonly customerLocations: CustomerLocationGeocodingService,
    private readonly rosterDriverHomes: RosterDriverHomeGeocodingService
  ) {}

  /**
   * Registers the recurring reconcile job (worker processes only, through
   * `workerProviders`). The queue's processor calls `reconcile`.
   */
  async onApplicationBootstrap() {
    try {
      if (!env.STOP_GEOCODING_ENABLED) {
        // Geocoding is off: drop the schedule a previous start registered.
        await unscheduleRecurringJob(this.bullQueue, SCHEDULER_ID);

        return;
      }

      await scheduleRecurringJob(this.bullQueue, {
        schedulerId: SCHEDULER_ID,
        jobName: GEOCODING_RECONCILE_JOB,
        everyMs: RECONCILE_INTERVAL_MS,
        runAtStartup: true,
      });
    } catch (error) {
      // Startup must not fail on Redis; the next start registers it again.
      this.logger.error(
        "Could not schedule geocoding-reconcile",
        error instanceof Error ? error.stack : undefined
      );
    }
  }

  async reconcile() {
    try {
      await this.scheduler.schedule(
        "stop",
        await this.stops.findOldestPendingIds(RECONCILE_BATCH_SIZE)
      );

      await this.scheduler.schedule(
        "customer_location",
        await this.customerLocations.findOldestPendingIds(RECONCILE_BATCH_SIZE)
      );

      await this.scheduler.schedule(
        "roster_driver_home",
        await this.rosterDriverHomes.findOldestPendingIds(RECONCILE_BATCH_SIZE)
      );
    } catch (error) {
      this.logger.error("Geocoding reconciliation failed", error);
    }
  }
}
