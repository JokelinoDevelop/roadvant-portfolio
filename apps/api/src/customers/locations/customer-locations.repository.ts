import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import type { GeofenceShape } from "@roadvant/shared/geofence";
import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";
import { z } from "zod";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import {
  customerLocations,
  deliveries,
  deliveryStops,
} from "@/core/database/schemas";
import type { GeocodeState } from "@/core/geocoding/geocodable-address";
import {
  arrivalAreaValues,
  placeColumnsWithArrivalArea,
} from "@/geofences/arrival-area.sql";

import { refreshDwellStatement } from "./customer-location-dwell.sql";
import type {
  CreateCustomerLocationInput,
  UpdateCustomerLocationInput,
} from "./dto/customer-location.dto";

type LocationScope = { organizationId: string; customerId: string };

const waitTimeSchema = z
  .object({ visitCount: z.number().int(), typicalMinutes: z.number().int() })
  .nullable();

const waitTimesSchema = z.object({
  pickup: waitTimeSchema,
  dropoff: waitTimeSchema,
});

function waitTimeFor(stopType: "pickup" | "dropoff") {
  return sql`(
    SELECT json_build_object('visitCount', d.visit_count, 'typicalMinutes', d.typical_dwell_minutes)
    FROM customer_location_dwell d
    WHERE d.customer_location_id = ${customerLocations.id} AND d.stop_type = ${stopType}
  )`;
}

/** Booked loads (not drafts, not cancelled) with a current stop at the location. */
const useCount = sql<number>`(
  SELECT count(DISTINCT ${deliveryStops.deliveryId})
  FROM ${deliveryStops}
  JOIN ${deliveries} ON ${deliveries.id} = ${deliveryStops.deliveryId}
  WHERE ${deliveryStops.customerLocationId} = ${customerLocations.id}
    AND ${deliveryStops.archivedAt} IS NULL
    AND ${deliveries.status} NOT IN ('draft', 'cancelled')
)::integer`.mapWith(Number);

/**
 * A location as the API shows it: its arrival area as a shape (no PostGIS
 * values) and its stored wait times per stop type.
 */
const LOCATION_COLUMNS = {
  ...placeColumnsWithArrivalArea(customerLocations),
  useCount,
  waitTimes:
    sql`json_build_object('pickup', ${waitTimeFor("pickup")}, 'dropoff', ${waitTimeFor("dropoff")})`.mapWith(
      (value) => waitTimesSchema.parse(value)
    ),
};

/** Writable columns for an input that may carry an arrival area. */
function locationValues<Input extends { arrivalArea?: GeofenceShape | null }>({
  arrivalArea,
  ...fields
}: Input) {
  return arrivalArea === undefined
    ? fields
    : { ...fields, ...arrivalAreaValues(arrivalArea) };
}

function inScope({ organizationId, customerId }: LocationScope) {
  return and(
    eq(customerLocations.organizationId, organizationId),
    eq(customerLocations.customerId, customerId)
  );
}

@Injectable()
export class CustomerLocationsRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  /** Current locations by name, then archived ones when included. */
  list(scope: LocationScope, includeArchived: boolean) {
    return this.txHost.tx
      .select(LOCATION_COLUMNS)
      .from(customerLocations)
      .where(
        and(
          inScope(scope),
          includeArchived ? undefined : isNull(customerLocations.archivedAt)
        )
      )
      .orderBy(
        sql`${customerLocations.archivedAt} IS NOT NULL`,
        asc(customerLocations.name),
        asc(customerLocations.id)
      );
  }

  /** Holds the row so an address edit computes its geocoding from the latest address. */
  async findByIdForUpdate(scope: LocationScope, locationId: string) {
    const [location] = await this.txHost.tx
      .select()
      .from(customerLocations)
      .where(and(inScope(scope), eq(customerLocations.id, locationId)))
      .limit(1)
      .for("update");

    return location ?? null;
  }

  /**
   * The customer's locations among `ids`, archived or not. The shared row lock
   * holds until the caller's transaction ends, so a location cannot be
   * archived while a stop is being planned from it.
   */
  async findManyForShare(scope: LocationScope, ids: readonly string[]) {
    if (ids.length === 0) {
      return [];
    }

    return await this.txHost.tx
      .select()
      .from(customerLocations)
      .where(and(inScope(scope), inArray(customerLocations.id, [...ids])))
      .for("share");
  }

  async create(
    scope: LocationScope,
    input: CreateCustomerLocationInput,
    geocodeState: GeocodeState
  ) {
    const [location] = await this.txHost.tx
      .insert(customerLocations)
      .values({ ...locationValues(input), ...geocodeState, ...scope })
      .returning(LOCATION_COLUMNS);

    if (!location) {
      throw new Error("Customer location insert returned no row");
    }

    return location;
  }

  async update(
    scope: LocationScope,
    locationId: string,
    changes:
      | (UpdateCustomerLocationInput & Partial<GeocodeState>)
      | { archivedAt: Date | null }
  ) {
    const [location] = await this.txHost.tx
      .update(customerLocations)
      .set("arrivalArea" in changes ? locationValues(changes) : changes)
      .where(and(inScope(scope), eq(customerLocations.id, locationId)))
      .returning(LOCATION_COLUMNS);

    return location ?? null;
  }

  /** Recomputes the location's stored wait times from its stays. */
  async refreshWaitTimes(locationId: string) {
    await this.txHost.tx.execute(
      refreshDwellStatement(sql`cl.id = ${locationId}`)
    );
  }
}
