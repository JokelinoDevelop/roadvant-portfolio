import type { RosterDriver } from "@/core/database/schemas";
import {
  GeocodeStatus,
  isSameAddress,
} from "@/core/geocoding/geocodable-address";
import type { GeocodableAddress } from "@/core/geocoding/geocodable-address";

/** A home base as written: city, region and country placed it; street and postal code are optional. */
export type HomeBaseAddress = {
  street: string | null;
  city: string;
  region: string;
  postalCode: string | null;
  country: string;
};

/** The roster driver's home base columns. */
export type HomeBaseColumns = Pick<
  RosterDriver,
  | "homeStreet"
  | "homeCity"
  | "homeRegion"
  | "homePostalCode"
  | "homeCountry"
  | "homeLatitude"
  | "homeLongitude"
  | "homeGeocodeStatus"
>;

const NO_HOME_BASE: HomeBaseColumns = {
  homeStreet: null,
  homeCity: null,
  homeRegion: null,
  homePostalCode: null,
  homeCountry: null,
  homeLatitude: null,
  homeLongitude: null,
  homeGeocodeStatus: null,
};

/** The stored home base as the geocoder's address; null when there is none. */
export function storedHomeBaseAddress(
  columns: HomeBaseColumns
): GeocodableAddress | null {
  if (columns.homeCity === null) {
    return null;
  }

  return {
    street: columns.homeStreet,
    city: columns.homeCity,
    region: columns.homeRegion,
    postalCode: columns.homePostalCode,
    country: columns.homeCountry,
  };
}

/**
 * The home base columns to write. An unchanged address keeps its geocoding;
 * a new one waits for a lookup with no coordinates, so a driver is never
 * placed at a previous address. Unlike a stop, a city is enough to geocode:
 * a home base only has to be roughly right.
 */
export function homeBaseColumnsFor(
  previous: HomeBaseColumns | undefined,
  next: HomeBaseAddress | null
): HomeBaseColumns {
  if (next === null) {
    return NO_HOME_BASE;
  }

  const address = {
    homeStreet: next.street,
    homeCity: next.city,
    homeRegion: next.region,
    homePostalCode: next.postalCode,
    homeCountry: next.country,
  };

  const previousAddress = previous ? storedHomeBaseAddress(previous) : null;

  if (previous && previousAddress && isSameAddress(previousAddress, next)) {
    return {
      ...address,
      homeLatitude: previous.homeLatitude,
      homeLongitude: previous.homeLongitude,
      homeGeocodeStatus: previous.homeGeocodeStatus,
    };
  }

  return {
    ...address,
    homeLatitude: null,
    homeLongitude: null,
    homeGeocodeStatus: GeocodeStatus.Pending,
  };
}
