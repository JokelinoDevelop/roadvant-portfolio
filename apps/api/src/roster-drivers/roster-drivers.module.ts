import { Module } from "@nestjs/common";

import { AnalyticsModule } from "@/analytics/analytics.module";
import { GeocodingModule } from "@/core/geocoding/geocoding.module";
import { RoutingModule } from "@/deliveries/routing/routing.module";

import { CandidateRoutingService } from "./candidates/candidate-routing.service";
import { RosterDriverCandidatesRepository } from "./candidates/roster-driver-candidates.repository";
import { RosterDriverCandidatesService } from "./candidates/roster-driver-candidates.service";
import { RosterDriverHomeGeocodingRepository } from "./home-base/roster-driver-home-geocoding.repository";
import { RosterDriverHomeGeocodingService } from "./home-base/roster-driver-home-geocoding.service";
import { RosterDriverPolicy } from "./policies/roster-driver.policy";
import { RosterDriversController } from "./roster-drivers.controller";
import { RosterDriversRepository } from "./roster-drivers.repository";
import { RosterDriversService } from "./roster-drivers.service";

@Module({
  imports: [AnalyticsModule, GeocodingModule, RoutingModule],
  controllers: [RosterDriversController],
  providers: [
    RosterDriversService,
    RosterDriversRepository,
    RosterDriverPolicy,
    RosterDriverHomeGeocodingService,
    RosterDriverHomeGeocodingRepository,
    RosterDriverCandidatesService,
    RosterDriverCandidatesRepository,
    CandidateRoutingService,
  ],
  exports: [RosterDriversService, RosterDriverHomeGeocodingService],
})
export class RosterDriversModule {}
