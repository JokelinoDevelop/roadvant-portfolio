import { Module } from "@nestjs/common";

import { AnalyticsModule } from "@/analytics/analytics.module";

import { CarriersController } from "./carriers.controller";
import { CarriersRepository } from "./carriers.repository";
import { CarriersService } from "./carriers.service";
import { CarrierDriversController } from "./drivers/carrier-drivers.controller";
import { CarrierDriversRepository } from "./drivers/carrier-drivers.repository";
import { CarrierDriversService } from "./drivers/carrier-drivers.service";
import { CarrierPolicy } from "./policies/carrier.policy";

@Module({
  imports: [AnalyticsModule],
  controllers: [CarriersController, CarrierDriversController],
  providers: [
    CarriersService,
    CarriersRepository,
    CarrierPolicy,
    CarrierDriversService,
    CarrierDriversRepository,
  ],
  exports: [CarriersService],
})
export class CarriersModule {}
