import { Module } from "@nestjs/common";

import { GeofenceShapesRepository } from "./geofence-shapes.repository";
import { GeofenceShapesService } from "./geofence-shapes.service";

/**
 * Arrival areas shared by facilities, stops and company zones: their storage
 * mapping and SQL rules (`arrival-area.sql.ts`), thresholds, and validation.
 */
@Module({
  providers: [GeofenceShapesRepository, GeofenceShapesService],
  exports: [GeofenceShapesService],
})
export class GeofencesModule {}
