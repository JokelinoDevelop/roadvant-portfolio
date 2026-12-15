import { Module } from "@nestjs/common";

import { ActivityWriterModule } from "../activity/activity-writer.module";
import { DeliveryCoreModule } from "../delivery/delivery-core.module";
import { DeliveryMessagesModule } from "../messages/delivery-messages.module";
import { TrackingModule } from "../tracking/tracking.module";
import { DeliveryCheckInsController } from "./delivery-check-ins.controller";
import { DeliveryCheckInsRepository } from "./delivery-check-ins.repository";
import { DeliveryCheckInsService } from "./delivery-check-ins.service";
import { DriverCheckInsService } from "./driver-check-ins.service";

/**
 * Driver check-ins: dispatchers and the scan ask, drivers answer.
 */
@Module({
  imports: [
    DeliveryCoreModule,
    TrackingModule,
    ActivityWriterModule,
    DeliveryMessagesModule,
  ],
  controllers: [DeliveryCheckInsController],
  providers: [
    DeliveryCheckInsRepository,
    DeliveryCheckInsService,
    DriverCheckInsService,
  ],
  exports: [
    DeliveryCheckInsRepository,
    DeliveryCheckInsService,
    DriverCheckInsService,
  ],
})
export class CheckInsModule {}
