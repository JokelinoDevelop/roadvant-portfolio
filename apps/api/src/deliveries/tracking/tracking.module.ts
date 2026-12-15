import { BullModule } from "@nestjs/bullmq";
import { Module } from "@nestjs/common";

import { workerProviders } from "@/core/queue/worker-providers";
import { PushDispatchModule } from "@/notifications/push/push-dispatch.module";

import { ActivityWriterModule } from "../activity/activity-writer.module";
import { DeliveryCoreModule } from "../delivery/delivery-core.module";
import { GeofencingModule } from "../geofencing/geofencing.module";
import { DistanceModule } from "../routing/distance.module";
import { TrackingRetentionProcessor } from "./retention/tracking-retention.processor";
import {
  TRACKING_RETENTION_QUEUE,
  TrackingRetentionQueue,
} from "./retention/tracking-retention.queue";
import { TrackingRetentionRepository } from "./retention/tracking-retention.repository";
import { TrackingRetentionService } from "./retention/tracking-retention.service";
import { TrackingClosureService } from "./tracking-closure.service";
import { TrackingCommandsRepository } from "./tracking-commands.repository";
import { TrackingCommandsService } from "./tracking-commands.service";
import { TrackingHistoryController } from "./tracking-history.controller";
import { TrackingHistoryRepository } from "./tracking-history.repository";
import { TrackingHistoryService } from "./tracking-history.service";
import { TrackingPointsRepository } from "./tracking-points.repository";
import { TrackingPointsService } from "./tracking-points.service";
import { TrackingSessionsRepository } from "./tracking-sessions.repository";
import { TrackingSessionsService } from "./tracking-sessions.service";
import { TripSummaryRepositoryModule } from "./trip-summary/trip-summary-repository.module";
import { TripSummaryController } from "./trip-summary/trip-summary.controller";
import { TripSummaryService } from "./trip-summary/trip-summary.service";
import { TrackingWakeRepository } from "./wake/tracking-wake.repository";
import { TrackingWakeService } from "./wake/tracking-wake.service";

/**
 * Tracking sessions and points, driver tracking commands, session closure,
 * wake pushes, route history, trip summary and route retention.
 */
@Module({
  imports: [
    DeliveryCoreModule,
    GeofencingModule,
    DistanceModule,
    ActivityWriterModule,
    TripSummaryRepositoryModule,
    PushDispatchModule,
    BullModule.registerQueue({ name: TRACKING_RETENTION_QUEUE }),
  ],
  controllers: [TrackingHistoryController, TripSummaryController],
  providers: [
    TrackingWakeRepository,
    TrackingWakeService,
    TrackingClosureService,
    TrackingCommandsRepository,
    TrackingCommandsService,
    TrackingPointsRepository,
    TrackingSessionsRepository,
    TrackingSessionsService,
    TrackingPointsService,
    TrackingHistoryRepository,
    TrackingHistoryService,
    TripSummaryService,
    TrackingRetentionRepository,
    TrackingRetentionService,
    ...workerProviders([TrackingRetentionQueue, TrackingRetentionProcessor]),
  ],
  exports: [
    TrackingWakeService,
    TrackingClosureService,
    TrackingCommandsService,
    TrackingSessionsRepository,
    TrackingSessionsService,
    TrackingPointsService,
  ],
})
export class TrackingModule {}
