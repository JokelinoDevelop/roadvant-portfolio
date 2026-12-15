import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import { and, asc, eq, isNull, sql } from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import { distanceMeters, geographyPoint } from "@/core/database/geography";
import {
  deliveries,
  deliveryStops,
  rosterDrivers,
} from "@/core/database/schemas";
import type { CustomerScope } from "@/teams/customer-scope/customer-scope";
import { customerInScope } from "@/teams/customer-scope/customer-scope.sql";

import {
  availabilityColumns,
  rosterDriverAvailabilityLaterals,
} from "../roster-driver-availability.sql";
import { rosterDriverHasJoined } from "../roster-driver-joined.sql";
import {
  originColumns,
  rosterDriverOriginLaterals,
} from "../roster-driver-origin.sql";

export type PickupPoint = { latitude: number; longitude: number };

@Injectable()
export class RosterDriverCandidatesRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  /**
   * Every current roster driver of the organization with availability,
   * origin, free-at time and straight-line distance to `pickup` (null when
   * the origin or the pickup is unknown). A roster is tens to a few hundred
   * drivers, so this is one bounded read, ordered by name.
   */
  findCandidates(
    organizationId: string,
    scope: CustomerScope,
    pickup: PickupPoint | null
  ) {
    const { tx } = this.txHost;
    const availability = rosterDriverAvailabilityLaterals(tx);
    const origins = rosterDriverOriginLaterals(tx, availability);
    const origin = originColumns(origins, availability.status);

    const distance = pickup
      ? sql<number | null>`round(${distanceMeters(
          origin.originPosition,
          geographyPoint(pickup.latitude, pickup.longitude)
        )})::integer`
      : sql<number | null>`NULL::integer`;

    const { originPosition: _originPosition, ...originFields } = origin;

    return tx
      .select({
        id: rosterDrivers.id,
        name: rosterDrivers.name,
        truckNumber: rosterDrivers.truckNumber,
        trailerNumber: rosterDrivers.trailerNumber,
        offDutyUntil: rosterDrivers.offDutyUntil,
        hasJoined: rosterDriverHasJoined,
        ...availabilityColumns(availability, scope),
        ...originFields,
        distanceMeters: distance,
      })
      .from(rosterDrivers)
      .leftJoinLateral(availability.currentLoad, sql`true`)
      .leftJoinLateral(availability.offeredLoad, sql`true`)
      .leftJoinLateral(origins.currentLoadEnd, sql`true`)
      .leftJoinLateral(origins.lastDrop, sql`true`)
      .where(
        and(
          eq(rosterDrivers.organizationId, organizationId),
          isNull(rosterDrivers.archivedAt)
        )
      )
      .orderBy(asc(rosterDrivers.name), asc(rosterDrivers.id));
  }

  /**
   * The delivery's first current pickup, in plan order, within the
   * organization. Undefined when the delivery is not the organization's;
   * `pickup` is null while that stop has no coordinates.
   */
  async findDeliveryPickup(
    organizationId: string,
    scope: CustomerScope,
    deliveryId: string
  ) {
    const [row] = await this.txHost.tx
      .select({
        deliveryId: deliveries.id,
        pickup: {
          latitude: deliveryStops.latitude,
          longitude: deliveryStops.longitude,
          appointmentStart: deliveryStops.appointmentStart,
          appointmentEnd: deliveryStops.appointmentEnd,
        },
      })
      .from(deliveries)
      .leftJoin(
        deliveryStops,
        and(
          eq(deliveryStops.deliveryId, deliveries.id),
          isNull(deliveryStops.archivedAt),
          eq(deliveryStops.type, "pickup"),
          sql`${deliveryStops.position} = (
            SELECT min(first_pickup.position) FROM ${deliveryStops} first_pickup
            WHERE first_pickup.delivery_id = ${deliveries.id}
              AND first_pickup.archived_at IS NULL
              AND first_pickup.type = 'pickup')`
        )
      )
      .where(
        and(
          eq(deliveries.organizationId, organizationId),
          eq(deliveries.id, deliveryId),
          customerInScope(scope, deliveries.customerId)
        )
      )
      .limit(1);

    return row;
  }
}
