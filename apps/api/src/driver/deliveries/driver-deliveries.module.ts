import { Module } from "@nestjs/common";

import { DeliveriesModule } from "@/deliveries/deliveries.module";

import { DriverReadsModule } from "../reads/driver-reads.module";
import { DriverDeliveriesController } from "./driver-deliveries.controller";

@Module({
  imports: [DriverReadsModule, DeliveriesModule],
  controllers: [DriverDeliveriesController],
})
export class DriverDeliveriesModule {}
