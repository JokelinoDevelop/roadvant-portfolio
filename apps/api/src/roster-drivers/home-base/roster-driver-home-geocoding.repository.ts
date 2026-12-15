import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import { and, asc, eq, isNull, sql } from "drizzle-orm";
import type { SQL } from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import { rosterDrivers } from "@/core/database/schemas";
import { GeocodeStatus } from "@/core/geocoding/geocodable-address";
import type {
  GeocodableAddress,
  GeocodedCoordinates,
} from "@/core/geocoding/geocodable-address";

const isPendingCurrentHomeBase = and(
  eq(rosterDrivers.homeGeocodeStatus, GeocodeStatus.Pending),
  isNull(rosterDrivers.archivedAt)
);

/** Home base columns compared null-safely, so a result lands only on the address it was looked up for. */
function hasHomeBase(address: GeocodableAddress): SQL {
  return sql`(${rosterDrivers.homeStreet}, ${rosterDrivers.homeCity}, ${rosterDrivers.homeRegion}, ${rosterDrivers.homePostalCode}, ${rosterDrivers.homeCountry}) IS NOT DISTINCT FROM (${address.street}::text, ${address.city}::text, ${address.region}::text, ${address.postalCode}::text, ${address.country}::text)`;
}

/** Geocoding reads and writes on roster drivers' home bases, mirroring customer locations'. */
@Injectable()
export class RosterDriverHomeGeocodingRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  async findPendingAddress(rosterDriverId: string) {
    const [driver] = await this.txHost.tx
      .select({
        street: rosterDrivers.homeStreet,
        city: rosterDrivers.homeCity,
        region: rosterDrivers.homeRegion,
        postalCode: rosterDrivers.homePostalCode,
        country: rosterDrivers.homeCountry,
      })
      .from(rosterDrivers)
      .where(
        and(eq(rosterDrivers.id, rosterDriverId), isPendingCurrentHomeBase)
      )
      .limit(1);

    return driver ?? null;
  }

  async findOldestPendingIds(limit: number) {
    const drivers = await this.txHost.tx
      .select({ id: rosterDrivers.id })
      .from(rosterDrivers)
      .where(isPendingCurrentHomeBase)
      .orderBy(asc(rosterDrivers.updatedAt))
      .limit(limit);

    return drivers.map((driver) => driver.id);
  }

  /**
   * Record a lookup outcome for a still-pending home base at the address that
   * was looked up. Keeps `updatedAt`, since geocoding is not an edit.
   */
  async recordLookup(
    rosterDriverId: string,
    address: GeocodableAddress,
    coordinates: GeocodedCoordinates | null
  ) {
    await this.txHost.tx
      .update(rosterDrivers)
      .set({
        homeLatitude: coordinates?.latitude ?? null,
        homeLongitude: coordinates?.longitude ?? null,
        homeGeocodeStatus: coordinates
          ? GeocodeStatus.Resolved
          : GeocodeStatus.Unresolved,
        updatedAt: sql`${rosterDrivers.updatedAt}`,
      })
      .where(
        and(
          eq(rosterDrivers.id, rosterDriverId),
          isPendingCurrentHomeBase,
          hasHomeBase(address)
        )
      );
  }

  async markFailed(rosterDriverId: string, address: GeocodableAddress) {
    await this.txHost.tx
      .update(rosterDrivers)
      .set({
        homeGeocodeStatus: GeocodeStatus.Failed,
        updatedAt: sql`${rosterDrivers.updatedAt}`,
      })
      .where(
        and(
          eq(rosterDrivers.id, rosterDriverId),
          isPendingCurrentHomeBase,
          hasHomeBase(address)
        )
      );
  }
}
