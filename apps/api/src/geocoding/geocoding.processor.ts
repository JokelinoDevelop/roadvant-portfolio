import { Processor } from "@nestjs/bullmq";
import { Injectable } from "@nestjs/common";
import type { Job } from "bullmq";

import type { GeocodingTargetService } from "@/core/geocoding/geocoding-target";
import { GeocodingClient } from "@/core/geocoding/geocoding.client";
import {
  GEOCODING_ATTEMPTS,
  GEOCODING_MIN_INTERVAL_MS,
  GEOCODING_QUEUE,
} from "@/core/geocoding/geocoding.queue";
import type {
  GeocodingJobData,
  GeocodingTarget,
} from "@/core/geocoding/geocoding.queue";
import { LoggedWorkerHost } from "@/core/queue/logged-worker-host";
import { CustomerLocationGeocodingService } from "@/customers/locations/customer-location-geocoding.service";
import { StopGeocodingService } from "@/deliveries/geocoding/stop-geocoding.service";
import { env } from "@/env";
import { RosterDriverHomeGeocodingService } from "@/roster-drivers/home-base/roster-driver-home-geocoding.service";

import {
  GEOCODING_RECONCILE_JOB,
  GeocodingReconciler,
} from "./geocoding.reconciler";

/**
 * Resolves one pending stop, customer location or home base per job, throttled
 * app-wide. A miss is recorded as `unresolved`; service errors retry and end
 * as `failed`. Coordinates are only ever the service's match for the
 * record's current address.
 */
@Processor(GEOCODING_QUEUE, {
  concurrency: 1,
  limiter: { max: 1, duration: GEOCODING_MIN_INTERVAL_MS },
})
@Injectable()
export class GeocodingProcessor extends LoggedWorkerHost {
  private readonly targets: Record<GeocodingTarget, GeocodingTargetService>;

  constructor(
    private readonly geocodingClient: GeocodingClient,
    stops: StopGeocodingService,
    customerLocations: CustomerLocationGeocodingService,
    rosterDriverHomes: RosterDriverHomeGeocodingService,
    private readonly reconciler: GeocodingReconciler
  ) {
    super();

    this.targets = {
      stop: stops,
      customer_location: customerLocations,
      roster_driver_home: rosterDriverHomes,
    };
  }

  async process(job: Job<GeocodingJobData>) {
    if (job.name === GEOCODING_RECONCILE_JOB) {
      await this.reconciler.reconcile();

      return;
    }

    if (!env.STOP_GEOCODING_ENABLED) {
      return;
    }

    const { target, id } = job.data;
    const owner = this.targets[target];
    const address = await owner.findPendingAddress(id);

    if (!address) {
      return;
    }

    try {
      const coordinates = await this.geocodingClient.geocode(address);

      await owner.recordLookup(id, address, coordinates);
    } catch (error) {
      const attempts = job.opts.attempts ?? GEOCODING_ATTEMPTS;

      if (job.attemptsMade + 1 >= attempts) {
        await owner.markFailed(id, address);
      }

      throw error;
    }
  }
}
