import { BullModule } from "@nestjs/bullmq";
import { Module } from "@nestjs/common";
import { TerminusModule } from "@nestjs/terminus";

import { workerProviders } from "@/core/queue/worker-providers";
import { CustomersModule } from "@/customers/customers.module";

import { ActivityWriterModule } from "../activity/activity-writer.module";
import { DeliveryCoreModule } from "../delivery/delivery-core.module";
import { DistanceModule } from "../routing/distance.module";
import { StopsModule } from "../stops/stops.module";
import { ContainmentRepository } from "./containment.repository";
import { DetectedStopProgressService } from "./detected-stop-progress.service";
import { GeofenceEvaluationHealthController } from "./geofence-evaluation-health.controller";
import { GeofenceEvaluationHealthIndicator } from "./geofence-evaluation.health";
import { GeofenceEvaluationOutboxHandler } from "./geofence-evaluation.outbox-handler";
import { GeofenceEvaluationProcessor } from "./geofence-evaluation.processor";
import {
  GEOFENCE_EVALUATION_QUEUE,
  GeofenceEvaluationQueue,
} from "./geofence-evaluation.queue";
import { GeofenceEvaluationReconciler } from "./geofence-evaluation.reconciler";
import { GeofenceSessionsRepository } from "./geofence-sessions.repository";
import { StopVisitsReadService } from "./stop-visits-read.service";
import { StopVisitsController } from "./stop-visits.controller";
import { StopVisitsRepository } from "./stop-visits.repository";
import { StopVisitsService } from "./stop-visits.service";
import { VisitConsequencesService } from "./visit-consequences.service";
import { VisitReplayService } from "./visit-replay.service";
import { VisitTracks } from "./visit-tracks";
import { VisitWriter } from "./visit-writer.service";
import { ZoneAlertsService } from "./zone-alerts.service";
import { ZoneVisitsRepository } from "./zone-visits.repository";

/**
 * Geofence evaluation of tracking points: stop and zone visits, containment,
 * detected stop progress, zone alerts, the evaluation queue, processor and
 * reconciler, and the evaluation lag check.
 */
@Module({
  imports: [
    DeliveryCoreModule,
    StopsModule,
    DistanceModule,
    ActivityWriterModule,
    CustomersModule,
    BullModule.registerQueue({ name: GEOFENCE_EVALUATION_QUEUE }),
    TerminusModule,
  ],
  controllers: [StopVisitsController, GeofenceEvaluationHealthController],
  providers: [
    StopVisitsRepository,
    GeofenceSessionsRepository,
    VisitWriter,
    ZoneAlertsService,
    ZoneVisitsRepository,
    ContainmentRepository,
    VisitTracks,
    GeofenceEvaluationHealthIndicator,
    VisitReplayService,
    DetectedStopProgressService,
    StopVisitsService,
    StopVisitsReadService,
    VisitConsequencesService,
    GeofenceEvaluationQueue,
    ...workerProviders([
      GeofenceEvaluationOutboxHandler,
      GeofenceEvaluationProcessor,
      GeofenceEvaluationReconciler,
    ]),
  ],
  exports: [GeofenceEvaluationQueue],
})
export class GeofencingModule {}
