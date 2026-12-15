import { geofenceShapeSchema } from "@roadvant/shared/geofence";
import type { GeofenceShape } from "@roadvant/shared/geofence";
import { getTableColumns, sql } from "drizzle-orm";
import type { SQL, SQLWrapper } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";

import {
  asGeoJson,
  covers,
  distanceMeters,
  geographyFromGeoJson,
  withinMeters,
} from "@/core/database/geography";

import { GEOFENCE_THRESHOLDS } from "./geofence.thresholds";

/**
 * The columns that make up a place's arrival area: its position, an optional
 * radius (null means the default) and an optional outline that replaces the
 * circle. Facilities, stops and company zones share this shape.
 */
export type ArrivalAreaColumns = {
  geoPosition: SQLWrapper;
  arrivalRadiusMeters: SQLWrapper;
  arrivalOutline: SQLWrapper;
};

function radiusMeters(place: ArrivalAreaColumns) {
  return sql<number>`coalesce(${place.arrivalRadiusMeters}, ${GEOFENCE_THRESHOLDS.defaultRadiusMeters})`;
}

/** Meters from `point` to the place's arrival area (0 inside it). */
export function distanceToArrivalArea(
  place: ArrivalAreaColumns,
  point: SQLWrapper
): SQL<number> {
  return sql<number>`CASE WHEN ${place.arrivalOutline} IS NOT NULL THEN ${distanceMeters(place.arrivalOutline, point)} ELSE greatest(0, ${distanceMeters(place.geoPosition, point)} - ${radiusMeters(place)}) END`;
}

/** The one rule for "inside a place's arrival area", used everywhere. */
export function insideArrivalArea(
  place: ArrivalAreaColumns,
  point: SQLWrapper
): SQL<boolean> {
  return sql<boolean>`CASE WHEN ${place.arrivalOutline} IS NOT NULL THEN ${covers(place.arrivalOutline, point)} ELSE ${withinMeters(place.geoPosition, point, radiusMeters(place))} END`;
}

/**
 * Inside the area's exit boundary: the circle grown to
 * `circleExitFactor` times its radius, or the outline grown by
 * `outlineExitMarginMeters`. Leaving the arrival area alone is not an exit.
 */
export function insideExitBoundary(
  place: ArrivalAreaColumns,
  point: SQLWrapper
): SQL<boolean> {
  return sql<boolean>`CASE WHEN ${place.arrivalOutline} IS NOT NULL THEN ${withinMeters(place.arrivalOutline, point, GEOFENCE_THRESHOLDS.outlineExitMarginMeters)} ELSE ${withinMeters(place.geoPosition, point, sql`${radiusMeters(place)} * ${GEOFENCE_THRESHOLDS.circleExitFactor}::double precision`)} END`;
}

/**
 * The place's arrival area as the shared `GeofenceShape` (null: the default
 * circle), built in SQL so no PostGIS value leaves the query.
 */
function arrivalAreaJson(place: ArrivalAreaColumns) {
  return sql`CASE WHEN ${place.arrivalOutline} IS NOT NULL THEN json_build_object('kind', 'outline', 'outline', ${asGeoJson(place.arrivalOutline)}) WHEN ${place.arrivalRadiusMeters} IS NOT NULL THEN json_build_object('kind', 'circle', 'radiusMeters', ${place.arrivalRadiusMeters}) END`;
}

export function arrivalAreaShape(place: ArrivalAreaColumns) {
  return sql<GeofenceShape | null>`${arrivalAreaJson(place)}`.mapWith((value) =>
    geofenceShapeSchema.nullable().parse(value)
  );
}

/** The shape of a place that always has one (a company zone). */
export function requiredAreaShape(place: ArrivalAreaColumns) {
  return sql<GeofenceShape>`${arrivalAreaJson(place)}`.mapWith((value) =>
    geofenceShapeSchema.parse(value)
  );
}

/** Column values that store `shape` (null: the default circle). */
export function arrivalAreaValues(shape: GeofenceShape | null) {
  if (shape === null) {
    return { arrivalRadiusMeters: null, arrivalOutline: null };
  }

  return shape.kind === "circle"
    ? { arrivalRadiusMeters: shape.radiusMeters, arrivalOutline: null }
    : {
        arrivalRadiusMeters: null,
        arrivalOutline: geographyFromGeoJson(shape.outline),
      };
}

/**
 * A place table's columns for reading, with its arrival area as a shape in
 * place of the PostGIS columns behind it.
 */
export function placeColumnsWithArrivalArea<
  Table extends PgTable & ArrivalAreaColumns,
>(table: Table) {
  const {
    geoPosition: _geoPosition,
    arrivalRadiusMeters: _arrivalRadiusMeters,
    arrivalOutline: _arrivalOutline,
    ...columns
  } = getTableColumns(table);

  return { ...columns, arrivalArea: arrivalAreaShape(table) };
}
