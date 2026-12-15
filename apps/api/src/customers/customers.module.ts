import { Module } from "@nestjs/common";

import { AnalyticsModule } from "@/analytics/analytics.module";
import { GeocodingModule } from "@/core/geocoding/geocoding.module";
import { GeofencesModule } from "@/geofences/geofences.module";
import { TeamsModule } from "@/teams/teams.module";

import { CustomerContactsController } from "./contacts/customer-contacts.controller";
import { CustomerContactsRepository } from "./contacts/customer-contacts.repository";
import { CustomerContactsService } from "./contacts/customer-contacts.service";
import { CustomersController } from "./customers.controller";
import { CustomersRepository } from "./customers.repository";
import { CustomersService } from "./customers.service";
import { CustomerLocationGeocodingRepository } from "./locations/customer-location-geocoding.repository";
import { CustomerLocationGeocodingService } from "./locations/customer-location-geocoding.service";
import { CustomerLocationsController } from "./locations/customer-locations.controller";
import { CustomerLocationsRepository } from "./locations/customer-locations.repository";
import { CustomerLocationsService } from "./locations/customer-locations.service";
import { CustomerLocationPolicy } from "./policies/customer-location.policy";
import { CustomerPolicy } from "./policies/customer.policy";

@Module({
  imports: [AnalyticsModule, GeocodingModule, GeofencesModule, TeamsModule],
  controllers: [
    CustomersController,
    CustomerLocationsController,
    CustomerContactsController,
  ],
  providers: [
    CustomersService,
    CustomersRepository,
    CustomerPolicy,
    CustomerLocationsService,
    CustomerLocationsRepository,
    CustomerLocationPolicy,
    CustomerLocationGeocodingService,
    CustomerLocationGeocodingRepository,
    CustomerContactsService,
    CustomerContactsRepository,
  ],
  exports: [
    CustomersService,
    CustomerLocationsService,
    CustomerLocationGeocodingService,
  ],
})
export class CustomersModule {}
