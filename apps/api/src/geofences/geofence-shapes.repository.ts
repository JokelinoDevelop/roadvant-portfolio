import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import type { GeofenceOutline } from "@roadvant/shared/geofence";
import { sql } from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import {
  areaSquareMeters,
  distanceMeters,
  geographyFromGeoJson,
  geographyPoint,
  isValidShape,
} from "@/core/database/geography";

export type Coordinates = { latitude: number; longitude: number };

export type OutlineMeasurement = {
  valid: boolean;
  areaSquareMeters: number;
  /** Distance to the place's position; null when it is not known yet. */
  distanceToPlaceMeters: number | null;
};

@Injectable()
export class GeofenceShapesRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  /** Validity, area and distance to the place, measured by PostGIS. */
  async measureOutline(
    outline: GeofenceOutline,
    place: Coordinates | null
  ): Promise<OutlineMeasurement> {
    const shape = sql`shape.area`;

    const distance = place
      ? distanceMeters(shape, geographyPoint(place.latitude, place.longitude))
      : sql<null>`NULL`;

    const rows = await this.txHost.tx.execute<{
      valid: boolean;
      area: number;
      distance: number | null;
    }>(sql`
      SELECT
        ${isValidShape(shape)} AS valid,
        ${areaSquareMeters(shape)} AS area,
        ${distance} AS distance
      FROM (SELECT ${geographyFromGeoJson(outline)} AS area) AS shape
    `);

    const [row] = rows.rows;

    if (!row) {
      throw new Error("Outline measurement returned no row");
    }

    return {
      valid: row.valid,
      areaSquareMeters: Number(row.area),
      distanceToPlaceMeters:
        row.distance === null ? null : Number(row.distance),
    };
  }

  /** A point inside the outline, to label it and center maps on it. */
  async labelPoint(outline: GeofenceOutline): Promise<Coordinates> {
    const rows = await this.txHost.tx.execute<{
      latitude: number;
      longitude: number;
    }>(sql`
      SELECT ST_Y(point) AS latitude, ST_X(point) AS longitude
      FROM (SELECT ST_PointOnSurface(${geographyFromGeoJson(outline)}::geometry) AS point) AS label
    `);

    const [row] = rows.rows;

    if (!row) {
      throw new Error("Outline label point returned no row");
    }

    return { latitude: Number(row.latitude), longitude: Number(row.longitude) };
  }
}
