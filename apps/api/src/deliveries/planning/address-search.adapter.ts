import tzLookup from "@photostructure/tz-lookup";

import type { GeocodedPlace } from "@/core/geocoding/geocoding.client";

import type { AddressSearchResult } from "./dto/address-search.dto";

function textOrNull(value: string | undefined) {
  return value?.trim() || null;
}

/**
 * A geocoder match as a stop's address: its parts named as a stop names
 * them, and the IANA zone at its coordinates so appointments there are local
 * to it. The name is the place's own (a business or landmark), else its
 * street, else the first part of the display name.
 */
export function fromNominatimPlace(place: GeocodedPlace): AddressSearchResult {
  const { address } = place;
  const road = textOrNull(address.road);

  const street = road
    ? [textOrNull(address.house_number), road].filter(Boolean).join(" ")
    : null;

  const city =
    textOrNull(address.city) ??
    textOrNull(address.town) ??
    textOrNull(address.village) ??
    textOrNull(address.hamlet) ??
    textOrNull(address.municipality);

  const name =
    textOrNull(place.name ?? undefined) ??
    street ??
    textOrNull(place.display_name.split(",")[0]) ??
    place.display_name;

  return {
    name,
    street,
    city,
    region: textOrNull(address.state),
    postalCode: textOrNull(address.postcode),
    country: textOrNull(address.country),
    timeZone: tzLookup(place.lat, place.lon),
    latitude: place.lat,
    longitude: place.lon,
  };
}
