import type { DriverDeliveryDetailResponseDtoOutput } from "@roadvant/api-client";

type DriverStop = DriverDeliveryDetailResponseDtoOutput["stops"][number];

/** The one-line address a maps app can search, or null when there is nothing to search. */
export function stopAddressLine(stop: DriverStop) {
  const line = [
    stop.street,
    stop.city,
    stop.region,
    stop.postalCode,
    stop.country,
  ]
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(", ");

  return line || null;
}

/** "720 Logistics Drive, Joliet, IL 60436": what a driver reads; the country is implied. */
export function stopDisplayAddress(stop: DriverStop) {
  const regionLine = [stop.region, stop.postalCode]
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(" ");

  const line = [stop.street?.trim(), stop.city?.trim(), regionLine]
    .filter(Boolean)
    .join(", ");

  return line || null;
}

/**
 * Driving directions in the platform's maps app: Apple Maps on iOS, Google Maps
 * elsewhere. Geocoded coordinates are preferred; otherwise the address is
 * searched as written, never a guessed location.
 */
export function stopDirectionsUrl(
  stop: DriverStop,
  platform: "ios" | "android"
) {
  const destination = stop.coordinates
    ? `${stop.coordinates.latitude},${stop.coordinates.longitude}`
    : stopAddressLine(stop);

  if (!destination) {
    return null;
  }

  const encoded = encodeURIComponent(destination);

  return platform === "ios"
    ? `https://maps.apple.com/?daddr=${encoded}&dirflg=d`
    : `https://www.google.com/maps/dir/?api=1&destination=${encoded}&travelmode=driving`;
}
