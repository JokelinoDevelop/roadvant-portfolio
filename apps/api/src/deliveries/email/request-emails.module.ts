import { BullModule } from "@nestjs/bullmq";
import { Module } from "@nestjs/common";

import { workerProviders } from "@/core/queue/worker-providers";

import { ActivityWriterModule } from "../activity/activity-writer.module";
import { DriverCancellationEmailOutcomeService } from "./driver-cancellation-email-outcome.service";
import { CANCELLATION_EMAIL_QUEUE } from "./driver-cancellation-email.constants";
import { DriverCancellationEmailProcessor } from "./driver-cancellation-email.processor";
import { DriverCancellationEmailQueue } from "./driver-cancellation-email.queue";
import { DriverCancellationEmailReconciler } from "./driver-cancellation-email.reconciler";
import { DriverCancellationEmailRepository } from "./driver-cancellation-email.repository";
import { RequestEmailOutcomeService } from "./request-email-outcome.service";
import { RequestEmailOutboxHandler } from "./request-email.outbox-handler";
import { RequestEmailProcessor } from "./request-email.processor";
import {
  DRIVER_REQUEST_EMAIL_QUEUE,
  RequestEmailQueue,
} from "./request-email.queue";
import { RequestEmailReconciler } from "./request-email.reconciler";
import { RequestEmailDispatchRepository } from "./request-email.repository";

/**
 * Driver request and cancellation emails: their dispatch records, queues,
 * processors, reconcilers and outcomes.
 */
@Module({
  imports: [
    ActivityWriterModule,
    BullModule.registerQueue({ name: CANCELLATION_EMAIL_QUEUE }),
    BullModule.registerQueue({ name: DRIVER_REQUEST_EMAIL_QUEUE }),
  ],
  providers: [
    DriverCancellationEmailRepository,
    DriverCancellationEmailOutcomeService,
    DriverCancellationEmailQueue,
    RequestEmailDispatchRepository,
    RequestEmailOutcomeService,
    RequestEmailQueue,
    ...workerProviders([
      RequestEmailOutboxHandler,
      DriverCancellationEmailProcessor,
      DriverCancellationEmailReconciler,
      RequestEmailProcessor,
      RequestEmailReconciler,
    ]),
  ],
  exports: [
    DriverCancellationEmailRepository,
    RequestEmailDispatchRepository,
    RequestEmailOutcomeService,
    RequestEmailQueue,
  ],
})
export class RequestEmailsModule {}
