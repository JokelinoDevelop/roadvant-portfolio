import type {
  GeocodableAddress,
  GeocodedCoordinates,
} from "./geocodable-address";

/**
 * What the geocoding worker needs from the slice that owns a geocoded table.
 * Each write is conditional on the record still being pending at the address
 * that was looked up, so a result never lands on a newer address.
 */
export type GeocodingTargetService = {
  /** The record's address while it waits for a lookup; null otherwise. */
  findPendingAddress: (id: string) => Promise<GeocodableAddress | null>;
  recordLookup: (
    id: string,
    address: GeocodableAddress,
    coordinates: GeocodedCoordinates | null
  ) => Promise<void>;
  /** Give up after the service kept failing; an address edit retries it. */
  markFailed: (id: string, address: GeocodableAddress) => Promise<void>;
  /** Pending records, oldest first, for reconciliation. */
  findOldestPendingIds: (limit: number) => Promise<string[]>;
};
