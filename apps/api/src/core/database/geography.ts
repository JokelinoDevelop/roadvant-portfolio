import { sql } from "drizzle-orm";
import type { SQL, SQLWrapper } from "drizzle-orm";
import { customType } from "drizzle-orm/pg-core";

/**
 * PostGIS `geography` columns and the spatial SQL this codebase uses. Every
 * geometric decision (containment, distance, validity, area) is made by
 * PostGIS through these helpers; no geometry is computed in TypeScript.
 *
 * `geography` rather than `geometry`: distances and areas are in meters on the
 * globe, with no projection to choose. Coordinates are WGS 84 (SRID 4326).
 */

declare const geographyBrand: unique symbol;

/**
 * A geography value as the driver returns it (hex EWKB). Opaque on purpose:
 * read a shape with {@link asGeoJson}, write one with {@link geographyFromGeoJson}
 * or {@link geographyPoint}; nothing outside a repository sees it.
 */
export type Geography = string & { readonly [geographyBrand]: true };

function geographyColumn(subtype: "Point" | "Polygon" | "LineString") {
  return customType<{ data: Geography; driverData: string }>({
    dataType: () => `geography(${subtype},4326)`,
  });
}

export const geographyPointColumn = geographyColumn("Point");

export const geographyPolygonColumn = geographyColumn("Polygon");

export const geographyLineStringColumn = geographyColumn("LineString");

type Numeric = SQLWrapper | number;

/** A GeoJSON geometry object, already validated (e.g. a `GeofenceOutline`). */
export type GeoJsonGeometry = { type: string; coordinates: unknown };

/** A point from latitude and longitude (columns or values). */
export function geographyPoint(latitude: Numeric, longitude: Numeric) {
  return sql<Geography>`ST_SetSRID(ST_MakePoint(${longitude}, ${latitude}), 4326)::geography`;
}

/** A geography from a GeoJSON geometry object. */
export function geographyFromGeoJson(geometry: GeoJsonGeometry) {
  return sql<Geography>`ST_SetSRID(ST_GeomFromGeoJSON(${JSON.stringify(geometry)}), 4326)::geography`;
}

/** The value as a parsed GeoJSON geometry (null stays null); validate it with Zod. */
export function asGeoJson(geography: SQLWrapper) {
  return sql<unknown>`ST_AsGeoJSON(${geography})::json`;
}

/** True when `left` and `right` are at most `meters` apart. Uses a GiST index on either side. */
export function withinMeters(
  left: SQLWrapper,
  right: SQLWrapper,
  meters: Numeric
): SQL<boolean> {
  return sql<boolean>`ST_DWithin(${left}, ${right}, ${meters})`;
}

/** True when `area` contains `point`, its boundary included. */
export function covers(area: SQLWrapper, point: SQLWrapper): SQL<boolean> {
  return sql<boolean>`ST_Covers(${area}, ${point})`;
}

/** Shortest distance in meters (0 when one contains the other). */
export function distanceMeters(
  left: SQLWrapper,
  right: SQLWrapper
): SQL<number> {
  return sql<number>`ST_Distance(${left}, ${right})`;
}

/** True when the shape is valid (an outline does not cross itself). */
export function isValidShape(geography: SQLWrapper): SQL<boolean> {
  return sql<boolean>`ST_IsValid(${geography}::geometry)`;
}

/** Area in square meters. */
export function areaSquareMeters(geography: SQLWrapper): SQL<number> {
  return sql<number>`ST_Area(${geography})`;
}
