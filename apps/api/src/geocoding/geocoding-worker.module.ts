import { BullModule } from "@nestjs/bullmq";
import { Module } from "@nestjs/common";

import { GeocodingModule } from "@/core/geocoding/geocoding.module";
import { GEOCODING_QUEUE } from "@/core/geocoding/geocoding.queue";
import { workerProviders } from "@/core/queue/worker-providers";
import { CustomersModule } from "@/customers/customers.module";
import { DeliveriesModule } from "@/deliveries/deliveries.module";
import { RosterDriversModule } from "@/roster-drivers/roster-drivers.module";

import { GeocodingProcessor } from "./geocoding.processor";
import { GeocodingReconciler } from "./geocoding.reconciler";

/**
 * Processes the geocoding queue for every geocoded table. Each slice keeps
 * its own reads and writes behind a `GeocodingTargetService`.
 */
@Module({
  imports: [
    GeocodingModule,
    // The reconciler registers its recurring job on this queue.
    BullModule.registerQueue({ name: GEOCODING_QUEUE }),
    DeliveriesModule,
    CustomersModule,
    RosterDriversModule,
  ],
  providers: [...workerProviders([GeocodingProcessor, GeocodingReconciler])],
})
export class GeocodingWorkerModule {}
