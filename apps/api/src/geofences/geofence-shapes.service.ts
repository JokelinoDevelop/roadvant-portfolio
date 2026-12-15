import { Injectable } from "@nestjs/common";
import type { GeofenceOutline, GeofenceShape } from "@roadvant/shared/geofence";

import { GeofenceShapesRepository } from "./geofence-shapes.repository";
import type { Coordinates } from "./geofence-shapes.repository";
import { GEOFENCE_THRESHOLDS } from "./geofence.thresholds";
import {
  OutlineCrossesItselfException,
  OutlineFarFromPlaceException,
  OutlineTooLargeException,
} from "./geofences.exceptions";

/**
 * Checks an arrival area before it is saved on a facility, stop or zone. The
 * schema already bounds a circle; an outline is checked by PostGIS: it must
 * be valid, facility-sized and contain or lie near the place's position when
 * that is known (a place not yet geocoded is checked on its next save).
 */
@Injectable()
export class GeofenceShapesService {
  constructor(private readonly shapes: GeofenceShapesRepository) {}

  async assertSavable(shape: GeofenceShape | null, place: Coordinates | null) {
    if (shape?.kind !== "outline") {
      return;
    }

    const measurement = await this.shapes.measureOutline(shape.outline, place);

    if (!measurement.valid) {
      throw new OutlineCrossesItselfException();
    }

    if (
      measurement.areaSquareMeters >
      GEOFENCE_THRESHOLDS.maxOutlineAreaSquareMeters
    ) {
      throw new OutlineTooLargeException();
    }

    if (
      measurement.distanceToPlaceMeters !== null &&
      measurement.distanceToPlaceMeters >
        GEOFENCE_THRESHOLDS.maxOutlineDistanceMeters
    ) {
      throw new OutlineFarFromPlaceException();
    }
  }

  /** Where to label an outline: a point inside it. */
  labelPoint(outline: GeofenceOutline) {
    return this.shapes.labelPoint(outline);
  }
}
