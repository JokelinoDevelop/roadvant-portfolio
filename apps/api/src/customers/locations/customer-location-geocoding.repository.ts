import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import { and, asc, eq, isNull, sql } from "drizzle-orm";
import type { SQL } from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import { customerLocations } from "@/core/database/schemas";
import { GeocodeStatus } from "@/core/geocoding/geocodable-address";
import type {
  GeocodableAddress,
  GeocodedCoordinates,
} from "@/core/geocoding/geocodable-address";

const isPendingCurrentLocation = and(
  eq(customerLocations.geocodeStatus, GeocodeStatus.Pending),
  isNull(customerLocations.archivedAt)
);

/** Address columns compared null-safely, so a result lands only on the address it was looked up for. */
function hasAddress(address: GeocodableAddress): SQL {
  return sql`(${customerLocations.street}, ${customerLocations.city}, ${customerLocations.region}, ${customerLocations.postalCode}, ${customerLocations.country}) IS NOT DISTINCT FROM (${address.street}::text, ${address.city}::text, ${address.region}::text, ${address.postalCode}::text, ${address.country}::text)`;
}

/** Geocoding reads and writes on customer locations, mirroring stops'. */
@Injectable()
export class CustomerLocationGeocodingRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  async findPendingAddress(locationId: string) {
    const [location] = await this.txHost.tx
      .select({
        street: customerLocations.street,
        city: customerLocations.city,
        region: customerLocations.region,
        postalCode: customerLocations.postalCode,
        country: customerLocations.country,
      })
      .from(customerLocations)
      .where(
        and(eq(customerLocations.id, locationId), isPendingCurrentLocation)
      )
      .limit(1);

    return location ?? null;
  }

  async findOldestPendingIds(limit: number) {
    const locations = await this.txHost.tx
      .select({ id: customerLocations.id })
      .from(customerLocations)
      .where(isPendingCurrentLocation)
      .orderBy(asc(customerLocations.updatedAt))
      .limit(limit);

    return locations.map((location) => location.id);
  }

  /**
   * Record a lookup outcome for a still-pending location at the address that
   * was looked up. Keeps `updatedAt`, since geocoding is not an edit.
   */
  async recordLookup(
    locationId: string,
    address: GeocodableAddress,
    coordinates: GeocodedCoordinates | null
  ) {
    await this.txHost.tx
      .update(customerLocations)
      .set({
        latitude: coordinates?.latitude ?? null,
        longitude: coordinates?.longitude ?? null,
        geocodeStatus: coordinates
          ? GeocodeStatus.Resolved
          : GeocodeStatus.Unresolved,
        updatedAt: sql`${customerLocations.updatedAt}`,
      })
      .where(
        and(
          eq(customerLocations.id, locationId),
          isPendingCurrentLocation,
          hasAddress(address)
        )
      );
  }

  async markFailed(locationId: string, address: GeocodableAddress) {
    await this.txHost.tx
      .update(customerLocations)
      .set({
        geocodeStatus: GeocodeStatus.Failed,
        updatedAt: sql`${customerLocations.updatedAt}`,
      })
      .where(
        and(
          eq(customerLocations.id, locationId),
          isPendingCurrentLocation,
          hasAddress(address)
        )
      );
  }
}
