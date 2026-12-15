import type { geocodeStatus } from "@/core/database/schemas";

type GeocodeStatusValue = (typeof geocodeStatus.enumValues)[number];

export const GeocodeStatus = {
  Pending: "pending",
  Resolved: "resolved",
  Unresolved: "unresolved",
  Failed: "failed",
} as const satisfies Record<string, GeocodeStatusValue>;

/** The structured address a geocoder searches, shared by stops and customer locations. */
export type GeocodableAddress = {
  street: string | null;
  city: string | null;
  region: string | null;
  postalCode: string | null;
  country: string | null;
};

export type GeocodedCoordinates = {
  latitude: number;
  longitude: number;
};

/** The geocoding columns of a stop or customer location. */
export type GeocodeState = {
  latitude: number | null;
  longitude: number | null;
  geocodeStatus: GeocodeStatusValue;
};

/** A geocoder can only place an address precisely with a street, city and country. */
export function hasGeocodableAddress(address: GeocodableAddress) {
  return Boolean(
    address.street?.trim() && address.city?.trim() && address.country?.trim()
  );
}

export function isSameAddress(
  previous: GeocodableAddress,
  next: GeocodableAddress
) {
  return (
    previous.street === next.street &&
    previous.city === next.city &&
    previous.region === next.region &&
    previous.postalCode === next.postalCode &&
    previous.country === next.country
  );
}

/**
 * Geocoding columns for a new or re-addressed row. Coordinates are always
 * cleared so a row never shows a location from its previous address.
 */
export function geocodeStateForNewAddress(
  address: GeocodableAddress
): GeocodeState {
  return {
    latitude: null,
    longitude: null,
    geocodeStatus: hasGeocodableAddress(address)
      ? GeocodeStatus.Pending
      : GeocodeStatus.Unresolved,
  };
}

/** Geocoding columns for an edited row: kept while its address is unchanged. */
export function geocodeStateAfterEdit(
  previous: (GeocodableAddress & GeocodeState) | undefined,
  next: GeocodableAddress
): GeocodeState {
  if (previous && isSameAddress(previous, next)) {
    return {
      latitude: previous.latitude,
      longitude: previous.longitude,
      geocodeStatus: previous.geocodeStatus,
    };
  }

  return geocodeStateForNewAddress(next);
}
