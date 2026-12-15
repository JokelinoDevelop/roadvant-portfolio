import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import { and, asc, eq, isNull, sql } from "drizzle-orm";
import type { SQL } from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import { deliveryStops } from "@/core/database/schemas";
import { GeocodeStatus } from "@/core/geocoding/geocodable-address";
import type {
  GeocodableAddress,
  GeocodedCoordinates,
} from "@/core/geocoding/geocodable-address";

const isPendingCurrentStop = and(
  eq(deliveryStops.geocodeStatus, GeocodeStatus.Pending),
  isNull(deliveryStops.archivedAt)
);

/** Address columns compared null-safely, so a result lands only on the address it was looked up for. */
function hasAddress(address: GeocodableAddress): SQL {
  return sql`(${deliveryStops.street}, ${deliveryStops.city}, ${deliveryStops.region}, ${deliveryStops.postalCode}, ${deliveryStops.country}) IS NOT DISTINCT FROM (${address.street}::text, ${address.city}::text, ${address.region}::text, ${address.postalCode}::text, ${address.country}::text)`;
}

@Injectable()
export class StopGeocodingRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  async findPendingAddress(stopId: string) {
    const [stop] = await this.txHost.tx
      .select({
        street: deliveryStops.street,
        city: deliveryStops.city,
        region: deliveryStops.region,
        postalCode: deliveryStops.postalCode,
        country: deliveryStops.country,
      })
      .from(deliveryStops)
      .where(and(eq(deliveryStops.id, stopId), isPendingCurrentStop))
      .limit(1);

    return stop ?? null;
  }

  async findPendingStopIds(deliveryId: string) {
    const stops = await this.txHost.tx
      .select({ id: deliveryStops.id })
      .from(deliveryStops)
      .where(
        and(eq(deliveryStops.deliveryId, deliveryId), isPendingCurrentStop)
      );

    return stops.map((stop) => stop.id);
  }

  async findOldestPendingStopIds(limit: number) {
    const stops = await this.txHost.tx
      .select({ id: deliveryStops.id })
      .from(deliveryStops)
      .where(isPendingCurrentStop)
      .orderBy(asc(deliveryStops.updatedAt))
      .limit(limit);

    return stops.map((stop) => stop.id);
  }

  /**
   * Record a lookup outcome for a still-pending stop and return its delivery.
   * Does nothing (null) when the address changed meanwhile; that newer address
   * stays pending for its own lookup. Keeps `updatedAt`, since geocoding is
   * not an edit to the stop.
   */
  async recordLookup(
    stopId: string,
    address: GeocodableAddress,
    coordinates: GeocodedCoordinates | null
  ) {
    const [stop] = await this.txHost.tx
      .update(deliveryStops)
      .set({
        latitude: coordinates?.latitude ?? null,
        longitude: coordinates?.longitude ?? null,
        geocodeStatus: coordinates
          ? GeocodeStatus.Resolved
          : GeocodeStatus.Unresolved,
        updatedAt: sql`${deliveryStops.updatedAt}`,
      })
      .where(
        and(
          eq(deliveryStops.id, stopId),
          isPendingCurrentStop,
          hasAddress(address)
        )
      )
      .returning({ deliveryId: deliveryStops.deliveryId });

    return stop?.deliveryId ?? null;
  }

  /** Give up on a still-pending stop and return its delivery; null when it moved on. */
  async markFailed(stopId: string, address: GeocodableAddress) {
    const [stop] = await this.txHost.tx
      .update(deliveryStops)
      .set({
        geocodeStatus: GeocodeStatus.Failed,
        updatedAt: sql`${deliveryStops.updatedAt}`,
      })
      .where(
        and(
          eq(deliveryStops.id, stopId),
          isPendingCurrentStop,
          hasAddress(address)
        )
      )
      .returning({ deliveryId: deliveryStops.deliveryId });

    return stop?.deliveryId ?? null;
  }
}
