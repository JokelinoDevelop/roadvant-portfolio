import { Module } from "@nestjs/common";

import { DeliveryCoreModule } from "../delivery/delivery-core.module";
import { ActivityWriterModule } from "./activity-writer.module";
import { ActivityRepository } from "./activity.repository";
import { ActivityService } from "./activity.service";
import { DeliveryActivityController } from "./delivery-activity.controller";

/**
 * A delivery's activity timeline: the read side and its endpoint. Re-exports
 * ActivityWriterModule, which every sub-module that records an event imports
 * directly.
 */
@Module({
  imports: [DeliveryCoreModule, ActivityWriterModule],
  controllers: [DeliveryActivityController],
  providers: [ActivityRepository, ActivityService],
  exports: [ActivityWriterModule],
})
export class ActivityModule {}
