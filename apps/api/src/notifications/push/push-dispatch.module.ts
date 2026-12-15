import { BullModule } from "@nestjs/bullmq";
import { Module } from "@nestjs/common";

import { workerProviders } from "@/core/queue/worker-providers";

import { DriverPushOutboxHandler } from "./driver-push.outbox-handler";
import { PUSH_QUEUE, PushQueue } from "./push.queue";
import { PushRepository } from "./push.repository";
import { PushScheduler } from "./push.scheduler";
import { TRACKING_WAKE_QUEUE, TrackingWakeQueue } from "./tracking-wake.queue";

/**
 * Queues driver pushes and silent tracking wake-ups. The delivery modules import it to schedule pushes
 * after their changes commit; the notifications module sends them.
 */
@Module({
  imports: [
    BullModule.registerQueue({ name: PUSH_QUEUE }),
    BullModule.registerQueue({ name: TRACKING_WAKE_QUEUE }),
  ],
  providers: [
    PushQueue,
    PushRepository,
    PushScheduler,
    TrackingWakeQueue,
    ...workerProviders([DriverPushOutboxHandler]),
  ],
  exports: [PushQueue, PushRepository, PushScheduler, TrackingWakeQueue],
})
export class PushDispatchModule {}
