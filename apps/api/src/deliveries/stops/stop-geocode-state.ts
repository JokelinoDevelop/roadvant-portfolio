import {
  GeocodeStatus,
  geocodeStateForNewAddress,
  isSameAddress,
} from "@/core/geocoding/geocodable-address";
import type {
  GeocodableAddress,
  GeocodeState,
} from "@/core/geocoding/geocodable-address";

/**
 * Geocoding columns for a written stop. A resolved stop whose address did not
 * change keeps its own coordinates, even if the location it was planned from
 * has since been edited. Otherwise a stop at the exact address of the
 * customer location it references reuses that location's resolved
 * coordinates instead of waiting for (or after failing) a lookup. A stop
 * with an unchanged address keeps its own state; anything else is looked up
 * afresh.
 */
export function geocodeStateForStop(
  previous: (GeocodableAddress & GeocodeState) | undefined,
  next: GeocodableAddress,
  location: (GeocodableAddress & GeocodeState) | undefined
): GeocodeState {
  const keepsResolvedState =
    previous?.geocodeStatus === GeocodeStatus.Resolved &&
    isSameAddress(previous, next);

  if (keepsResolvedState) {
    return {
      latitude: previous.latitude,
      longitude: previous.longitude,
      geocodeStatus: previous.geocodeStatus,
    };
  }

  // A resolved location at this exact address places the stop, also one whose
  // own lookup missed or failed.
  if (
    location?.geocodeStatus === GeocodeStatus.Resolved &&
    isSameAddress(location, next)
  ) {
    return {
      latitude: location.latitude,
      longitude: location.longitude,
      geocodeStatus: GeocodeStatus.Resolved,
    };
  }

  if (previous && isSameAddress(previous, next)) {
    return {
      latitude: previous.latitude,
      longitude: previous.longitude,
      geocodeStatus: previous.geocodeStatus,
    };
  }

  return geocodeStateForNewAddress(next);
}
