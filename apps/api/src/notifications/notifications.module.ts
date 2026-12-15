import { BullModule } from "@nestjs/bullmq";
import { Module } from "@nestjs/common";

import { workerProviders } from "@/core/queue/worker-providers";
import { DeliveriesModule } from "@/deliveries/deliveries.module";
import { DriverPushTokensModule } from "@/driver/push/driver-push-tokens.module";

import { NotificationCleanupProcessor } from "./cleanup/notification-cleanup.processor";
import {
  NOTIFICATION_CLEANUP_QUEUE,
  NotificationCleanupQueue,
} from "./cleanup/notification-cleanup.queue";
import { DeliveryEventContextRepository } from "./delivery-events/delivery-event-context.repository";
import { DeliveryEventNotifications } from "./delivery-events/delivery-event-notifications.service";
import { DeliveryEventsOutboxHandler } from "./delivery-events/delivery-events.outbox-handler";
import { AttentionCandidatesRepository } from "./detection/attention-candidates.repository";
import {
  ATTENTION_SCAN_QUEUE,
  AttentionNotifier,
} from "./detection/attention-notifier";
import { AttentionScanProcessor } from "./detection/attention-scan.processor";
import { NotificationEmailProcessor } from "./email/notification-email.processor";
import {
  NOTIFICATION_EMAIL_QUEUE,
  NotificationEmailQueue,
} from "./email/notification-email.queue";
import { NotificationEmailReconciler } from "./email/notification-email.reconciler";
import { NotificationEmailRepository } from "./email/notification-email.repository";
import { NotificationWriterModule } from "./notification-writer.module";
import { NotificationsController } from "./notifications.controller";
import { NotificationsRepository } from "./notifications.repository";
import { NotificationsService } from "./notifications.service";
import { NotificationPreferencesController } from "./preferences/notification-preferences.controller";
import { NotificationPreferencesRepository } from "./preferences/notification-preferences.repository";
import { NotificationPreferencesService } from "./preferences/notification-preferences.service";
import { ExpoPushClient } from "./push/expo-push.client";
import { PushDispatchModule } from "./push/push-dispatch.module";
import { PushProcessor } from "./push/push.processor";
import { PUSH_QUEUE } from "./push/push.queue";
import { PushReconciler } from "./push/push.reconciler";
import { TrackingWakeProcessor } from "./push/tracking-wake.processor";

/**
 * Notifications: the reader's inbox and preferences, time-based detection,
 * driver push and broker email sending, and retention.
 * Delivery facts recorded in the outbox become notifications in
 * `delivery-events/`.
 */
@Module({
  imports: [
    NotificationWriterModule,
    PushDispatchModule,
    DriverPushTokensModule,
    DeliveriesModule,
    BullModule.registerQueue({ name: ATTENTION_SCAN_QUEUE }),
    // PushDispatchModule owns this queue; the reconciler schedules on it.
    BullModule.registerQueue({ name: PUSH_QUEUE }),
    BullModule.registerQueue({ name: NOTIFICATION_CLEANUP_QUEUE }),
    BullModule.registerQueue({ name: NOTIFICATION_EMAIL_QUEUE }),
  ],
  controllers: [NotificationsController, NotificationPreferencesController],
  providers: [
    NotificationsRepository,
    NotificationsService,
    AttentionCandidatesRepository,
    DeliveryEventContextRepository,
    DeliveryEventNotifications,
    ExpoPushClient,
    NotificationPreferencesRepository,
    NotificationPreferencesService,
    NotificationEmailQueue,
    NotificationEmailRepository,
    ...workerProviders([
      AttentionNotifier,
      AttentionScanProcessor,
      DeliveryEventsOutboxHandler,
      NotificationCleanupQueue,
      NotificationCleanupProcessor,
      PushProcessor,
      PushReconciler,
      TrackingWakeProcessor,
      NotificationEmailProcessor,
      NotificationEmailReconciler,
    ]),
  ],
})
export class NotificationsModule {}
