import { Module } from "@nestjs/common";

import { GeocodingModule } from "@/core/geocoding/geocoding.module";
import { RoutingModule } from "@/deliveries/routing/routing.module";

import { AddressSearchService } from "./address-search.service";
import { DeliveryPlanningController } from "./delivery-planning.controller";
import { DeliveryPlanningRepository } from "./delivery-planning.repository";
import { DeliveryPlanningService } from "./delivery-planning.service";
import { RouteEstimateService } from "./route-estimate.service";

/** Suggestions for composing a delivery; reads only. */
@Module({
  imports: [GeocodingModule, RoutingModule],
  controllers: [DeliveryPlanningController],
  providers: [
    DeliveryPlanningService,
    DeliveryPlanningRepository,
    AddressSearchService,
    RouteEstimateService,
  ],
})
export class DeliveryPlanningModule {}
