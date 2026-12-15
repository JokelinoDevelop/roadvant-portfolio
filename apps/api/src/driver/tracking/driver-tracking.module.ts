import { Module } from "@nestjs/common";

import { DeliveriesModule } from "@/deliveries/deliveries.module";

import { DriverTrackingController } from "./driver-tracking.controller";

@Module({
  imports: [DeliveriesModule],
  controllers: [DriverTrackingController],
})
export class DriverTrackingModule {}
