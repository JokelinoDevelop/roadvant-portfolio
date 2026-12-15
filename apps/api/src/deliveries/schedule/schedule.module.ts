import { Module } from "@nestjs/common";

import { DeliveryScheduleRepository } from "./delivery-schedule.repository";
import { DeliveryScheduleService } from "./delivery-schedule.service";

/**
 * The board's schedule: loads by day and driver, reads only. Its controller
 * is registered in `DeliveriesModule`, ahead of the `/deliveries/:id` routes
 * its path would otherwise be taken for.
 */
@Module({
  providers: [DeliveryScheduleRepository, DeliveryScheduleService],
  exports: [DeliveryScheduleService],
})
export class ScheduleModule {}
