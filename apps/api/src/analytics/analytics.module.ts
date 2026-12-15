import { Module } from "@nestjs/common";

import { AnalyticsController } from "./analytics.controller";
import { AnalyticsRepository } from "./analytics.repository";
import { AnalyticsService } from "./analytics.service";
import { CarrierPerformanceRepository } from "./carrier-performance.repository";
import { CarrierPerformanceService } from "./carrier-performance.service";
import { CustomerPerformanceRepository } from "./customer-performance.repository";
import { CustomerPerformanceService } from "./customer-performance.service";
import { RosterDriverPerformanceRepository } from "./roster-driver-performance.repository";
import { RosterDriverPerformanceService } from "./roster-driver-performance.service";

@Module({
  controllers: [AnalyticsController],
  providers: [
    AnalyticsService,
    AnalyticsRepository,
    CarrierPerformanceService,
    CarrierPerformanceRepository,
    CustomerPerformanceService,
    CustomerPerformanceRepository,
    RosterDriverPerformanceService,
    RosterDriverPerformanceRepository,
  ],
  exports: [
    CarrierPerformanceService,
    CustomerPerformanceService,
    RosterDriverPerformanceService,
  ],
})
export class AnalyticsModule {}
