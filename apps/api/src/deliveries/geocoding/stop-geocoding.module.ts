import { Module } from "@nestjs/common";

import { GeocodingModule } from "@/core/geocoding/geocoding.module";
import { workerProviders } from "@/core/queue/worker-providers";

import { GeofencingModule } from "../geofencing/geofencing.module";
import { DistanceModule } from "../routing/distance.module";
import { StopGeocodingOutboxHandler } from "./stop-geocoding.outbox-handler";
import { StopGeocodingRepository } from "./stop-geocoding.repository";
import { StopGeocodingScheduler } from "./stop-geocoding.scheduler";
import { StopGeocodingService } from "./stop-geocoding.service";

/**
 * Geocoding of stop addresses: the pending lookups, their results and the
 * scheduler that queues them.
 */
@Module({
  imports: [GeocodingModule, GeofencingModule, DistanceModule],
  providers: [
    StopGeocodingRepository,
    StopGeocodingService,
    StopGeocodingScheduler,
    ...workerProviders([StopGeocodingOutboxHandler]),
  ],
  exports: [StopGeocodingService, StopGeocodingScheduler],
})
export class StopGeocodingModule {}
