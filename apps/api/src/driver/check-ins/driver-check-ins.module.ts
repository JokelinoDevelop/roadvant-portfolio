import { Module } from "@nestjs/common";

import { DeliveriesModule } from "@/deliveries/deliveries.module";

import { DriverCheckInsController } from "./driver-check-ins.controller";

@Module({
  imports: [DeliveriesModule],
  controllers: [DriverCheckInsController],
})
export class DriverCheckInsModule {}
