/** Mean Earth radius, the sphere every distance here is measured on. */
export const EARTH_RADIUS_METERS = 6_371_008.8;

export type GeoPosition = { latitude: number; longitude: number };

function toRadians(degrees: number) {
  return (degrees * Math.PI) / 180;
}

/** Great-circle distance on a spherical Earth (mean radius), in meters. */
export function haversineMeters(from: GeoPosition, to: GeoPosition) {
  const deltaLatitude = toRadians(to.latitude - from.latitude);
  const deltaLongitude = toRadians(to.longitude - from.longitude);

  const a =
    Math.sin(deltaLatitude / 2) ** 2 +
    Math.cos(toRadians(from.latitude)) *
      Math.cos(toRadians(to.latitude)) *
      Math.sin(deltaLongitude / 2) ** 2;

  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.min(1, Math.sqrt(a)));
}
