import { Module } from "@nestjs/common";

import { NotificationRecipientsRepository } from "./notification-recipients.repository";
import { NotificationWriterRepository } from "./notification-writer.repository";
import { NotificationWriter } from "./notification-writer.service";

/**
 * The notification writer on its own: used by the delivery fact handler and
 * the attention scan in this feature. Delivery modules record facts instead
 * (see README, "From delivery facts").
 */
@Module({
  providers: [
    NotificationRecipientsRepository,
    NotificationWriterRepository,
    NotificationWriter,
  ],
  exports: [NotificationWriter],
})
export class NotificationWriterModule {}
