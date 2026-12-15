import { BullModule } from "@nestjs/bullmq";
import { Module } from "@nestjs/common";

import { workerProviders } from "@/core/queue/worker-providers";

import { ApproachModule } from "../approach/approach.module";
import { RouteCorridorRepository } from "../geofencing/route-corridor.repository";
import { DrivingDistanceOutboxHandler } from "./driving-distance.outbox-handler";
import { DrivingDistanceProcessor } from "./driving-distance.processor";
import {
  DRIVING_DISTANCE_QUEUE,
  DrivingDistanceQueue,
} from "./driving-distance.queue";
import { DrivingDistanceReconciler } from "./driving-distance.reconciler";
import { DrivingDistanceRepository } from "./driving-distance.repository";
import { RemainingDistanceOutboxHandler } from "./remaining-distance.outbox-handler";
import { RemainingDistanceProcessor } from "./remaining-distance.processor";
import {
  REMAINING_DISTANCE_QUEUE,
  RemainingDistanceQueue,
} from "./remaining-distance.queue";
import { RemainingDistanceRepository } from "./remaining-distance.repository";
import { RemainingDistanceService } from "./remaining-distance.service";
import { RoutingModule } from "./routing.module";

/**
 * Driving distance between stops and remaining distance to the next stop:
 * their queues, processors, reconciler and stored results. The route corridor
 * repository lives in geofencing/ but only remaining distance reads it, so it
 * is registered here.
 */
@Module({
  imports: [
    RoutingModule,
    ApproachModule,
    BullModule.registerQueue({ name: DRIVING_DISTANCE_QUEUE }),
    BullModule.registerQueue({ name: REMAINING_DISTANCE_QUEUE }),
  ],
  providers: [
    DrivingDistanceRepository,
    DrivingDistanceQueue,
    RemainingDistanceQueue,
    RemainingDistanceRepository,
    RemainingDistanceService,
    RouteCorridorRepository,
    ...workerProviders([
      DrivingDistanceOutboxHandler,
      RemainingDistanceOutboxHandler,
      DrivingDistanceProcessor,
      DrivingDistanceReconciler,
      RemainingDistanceProcessor,
    ]),
  ],
  exports: [DrivingDistanceQueue, RemainingDistanceQueue],
})
export class DistanceModule {}
