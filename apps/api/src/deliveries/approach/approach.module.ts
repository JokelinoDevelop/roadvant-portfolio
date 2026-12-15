import { BullModule } from "@nestjs/bullmq";
import { Module } from "@nestjs/common";

import { workerProviders } from "@/core/queue/worker-providers";

import { ApproachAlertsRepository } from "./approach-alerts.repository";
import { ApproachAlertsService } from "./approach-alerts.service";
import { ApproachEmailOutboxHandler } from "./approach-email.outbox-handler";
import { ApproachEmailProcessor } from "./approach-email.processor";
import {
  APPROACH_EMAIL_QUEUE,
  ApproachEmailQueue,
} from "./approach-email.queue";
import { ApproachEmailReconciler } from "./approach-email.reconciler";

/**
 * Approach alerts: the notification and the shipper email sent when the driver
 * is about 30 minutes from a stop.
 */
@Module({
  imports: [BullModule.registerQueue({ name: APPROACH_EMAIL_QUEUE })],
  providers: [
    ApproachAlertsRepository,
    ApproachAlertsService,
    ApproachEmailQueue,
    ...workerProviders([
      ApproachEmailOutboxHandler,
      ApproachEmailProcessor,
      ApproachEmailReconciler,
    ]),
  ],
  exports: [ApproachAlertsService],
})
export class ApproachModule {}
