import { DEFAULT_ARRIVAL_RADIUS_METERS } from "@roadvant/shared/geofence";
import type { GeofenceShape } from "@roadvant/shared/geofence";
import type { Feature, Polygon } from "geojson";

export type MapPosition = [longitude: number, latitude: number];

const CIRCLE_VERTICES = 64;
const EARTH_RADIUS_METERS = 6_371_008.8;

/**
 * A circle drawn as a polygon, for display only: whether a truck is inside an
 * arrival area is decided by the API's database, never by this outline.
 */
function circleRing(center: MapPosition, radiusMeters: number): MapPosition[] {
  const [longitude, latitude] = center;
  const angular = radiusMeters / EARTH_RADIUS_METERS;
  const latitudeRad = (latitude * Math.PI) / 180;
  const longitudeRad = (longitude * Math.PI) / 180;

  const ring = Array.from({ length: CIRCLE_VERTICES }, (_, index) => {
    const bearing = (2 * Math.PI * index) / CIRCLE_VERTICES;
    const pointLatitude = Math.asin(
      Math.sin(latitudeRad) * Math.cos(angular) +
        Math.cos(latitudeRad) * Math.sin(angular) * Math.cos(bearing)
    );
    const pointLongitude =
      longitudeRad +
      Math.atan2(
        Math.sin(bearing) * Math.sin(angular) * Math.cos(latitudeRad),
        Math.cos(angular) - Math.sin(latitudeRad) * Math.sin(pointLatitude)
      );

    return [
      (pointLongitude * 180) / Math.PI,
      (pointLatitude * 180) / Math.PI,
    ] as MapPosition;
  });

  return [...ring, ring[0] ?? center];
}

/** The arrival area around `center` as a GeoJSON polygon (null: the default circle). */
export function arrivalAreaFeature(
  area: GeofenceShape | null,
  center: MapPosition,
  properties: Record<string, string> = {}
): Feature<Polygon> {
  const coordinates =
    area?.kind === "outline"
      ? (area.outline.coordinates as MapPosition[][])
      : [
          circleRing(
            center,
            area?.kind === "circle"
              ? area.radiusMeters
              : DEFAULT_ARRIVAL_RADIUS_METERS
          ),
        ];

  return {
    type: "Feature",
    geometry: { type: "Polygon", coordinates },
    properties,
  };
}
