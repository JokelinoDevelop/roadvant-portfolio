import { Module } from "@nestjs/common";

import { GeofencesModule } from "@/geofences/geofences.module";

import { ZonesController } from "./zones.controller";
import { ZonesRepository } from "./zones.repository";
import { ZonesService } from "./zones.service";

@Module({
  imports: [GeofencesModule],
  controllers: [ZonesController],
  providers: [ZonesService, ZonesRepository],
})
export class ZonesModule {}
