import { Module } from "@nestjs/common";

import { DriverStatsController } from "./driver-stats.controller";
import { DriverStatsRepository } from "./driver-stats.repository";
import { DriverStatsService } from "./driver-stats.service";

@Module({
  controllers: [DriverStatsController],
  providers: [DriverStatsRepository, DriverStatsService],
})
export class DriverStatsModule {}
