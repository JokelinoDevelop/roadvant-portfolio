import type { TransactionHost } from "@nestjs-cls/transactional";
import { and, desc, eq, isNull, or, sql } from "drizzle-orm";
import type { SQLWrapper } from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import type { Geography } from "@/core/database/geography";
import {
  deliveries,
  deliveryTrackingSessions,
  driverRequests,
  rosterDrivers,
} from "@/core/database/schemas";
import type { CustomerScope } from "@/teams/customer-scope/customer-scope";
import { customerInScope } from "@/teams/customer-scope/customer-scope.sql";

import type { RosterDriverAvailabilityStatus } from "./dto/roster-driver-availability.dto";

type Tx = TransactionHost<DrizzleTransactionAdapter>["tx"];

/**
 * Lateral subqueries that derive a roster driver's availability from their
 * open loads, joined beside a `roster_drivers` row. The list, the picker and
 * the detail page all read availability through these, so they agree.
 *
 * - The **current load** is an active delivery run by the driver whose
 *   request they accepted; its live position is the last position the
 *   geofence engine stored on that assignment's open tracking session, so
 *   no read scans points.
 * - The **offered load** is an awaiting-driver delivery run by the driver
 *   whose pending request has not expired.
 */
export function rosterDriverAvailabilityLaterals(tx: Tx) {
  const currentLoad = tx
    .select({
      deliveryId: sql<string>`${deliveries.id}`.as("current_delivery_id"),
      customerId: sql<string>`${deliveries.customerId}`.as(
        "current_customer_id"
      ),
      loadNumber: sql<string>`${deliveries.loadNumber}`.as(
        "current_load_number"
      ),
      requestId: sql<string>`${driverRequests.id}`.as("current_request_id"),
      lastLocationAt:
        sql<Date | null>`${deliveryTrackingSessions.lastPositionAt}`
          .mapWith(deliveryTrackingSessions.lastPositionAt)
          .as("current_last_location_at"),
      livePosition:
        sql<Geography | null>`${deliveryTrackingSessions.lastPosition}`.as(
          "current_live_position"
        ),
    })
    .from(deliveries)
    .innerJoin(
      driverRequests,
      and(
        eq(driverRequests.deliveryId, deliveries.id),
        eq(driverRequests.state, "accepted")
      )
    )
    // At most one open session per driver, so this keeps one row.
    .leftJoin(
      deliveryTrackingSessions,
      and(
        eq(deliveryTrackingSessions.requestId, driverRequests.id),
        isNull(deliveryTrackingSessions.endedAt)
      )
    )
    .where(
      and(
        eq(deliveries.organizationId, rosterDrivers.organizationId),
        eq(deliveries.rosterDriverId, rosterDrivers.id),
        eq(deliveries.status, "active")
      )
    )
    .orderBy(desc(driverRequests.acceptedAt), desc(deliveries.id))
    .limit(1)
    .as("current_load");

  const offeredLoad = tx
    .select({
      deliveryId: sql<string>`${deliveries.id}`.as("offered_delivery_id"),
      customerId: sql<string>`${deliveries.customerId}`.as(
        "offered_customer_id"
      ),
      loadNumber: sql<string>`${deliveries.loadNumber}`.as(
        "offered_load_number"
      ),
    })
    .from(deliveries)
    .innerJoin(
      driverRequests,
      and(
        eq(driverRequests.deliveryId, deliveries.id),
        eq(driverRequests.state, "pending")
      )
    )
    .where(
      and(
        eq(deliveries.organizationId, rosterDrivers.organizationId),
        eq(deliveries.rosterDriverId, rosterDrivers.id),
        eq(deliveries.status, "awaiting_driver"),
        or(
          isNull(driverRequests.expiresAt),
          sql`${driverRequests.expiresAt} > now()`
        )
      )
    )
    .orderBy(desc(driverRequests.sentAt), desc(deliveries.id))
    .limit(1)
    .as("offered_load");

  const status = sql<RosterDriverAvailabilityStatus>`case when ${currentLoad.deliveryId} is not null then 'on_load' when ${offeredLoad.deliveryId} is not null then 'pending_request' else 'free' end`;

  return { currentLoad, offeredLoad, status };
}

export type RosterDriverAvailabilityLaterals = ReturnType<
  typeof rosterDriverAvailabilityLaterals
>;

/**
 * The columns a query selects to describe availability. The status always
 * shows, since it describes the organization's own driver; the load's id and
 * number are null when the load's customer is outside the viewer's scope.
 */
export function availabilityColumns(
  { currentLoad, offeredLoad, status }: RosterDriverAvailabilityLaterals,
  scope: CustomerScope
) {
  const visible = <T>(customerId: SQLWrapper, column: SQLWrapper) => {
    const inScope = customerInScope(scope, customerId);

    return inScope
      ? sql<T | null>`CASE WHEN ${inScope} THEN ${column} END`
      : sql<T | null>`${column}`;
  };

  return {
    availabilityStatus: status,
    currentDeliveryId: visible<string>(
      currentLoad.customerId,
      currentLoad.deliveryId
    ),
    currentLoadNumber: visible<string>(
      currentLoad.customerId,
      currentLoad.loadNumber
    ),
    lastLocationAt: currentLoad.lastLocationAt,
    offeredDeliveryId: visible<string>(
      offeredLoad.customerId,
      offeredLoad.deliveryId
    ),
    offeredLoadNumber: visible<string>(
      offeredLoad.customerId,
      offeredLoad.loadNumber
    ),
  };
}

type AvailabilityRow = {
  availabilityStatus: RosterDriverAvailabilityStatus;
  currentDeliveryId: string | null;
  currentLoadNumber: string | null;
  lastLocationAt: Date | null;
  offeredDeliveryId: string | null;
  offeredLoadNumber: string | null;
};

/**
 * The response's availability for a row selected with {@link availabilityColumns}.
 * A load outside the viewer's scope keeps its status with `delivery: null`.
 */
export function toAvailability(row: AvailabilityRow) {
  if (row.availabilityStatus === "on_load") {
    return {
      status: row.availabilityStatus,
      delivery: deliveryRef(row.currentDeliveryId, row.currentLoadNumber),
      lastLocationAt: row.lastLocationAt,
    };
  }

  if (row.availabilityStatus === "pending_request") {
    return {
      status: row.availabilityStatus,
      delivery: deliveryRef(row.offeredDeliveryId, row.offeredLoadNumber),
      lastLocationAt: null,
    };
  }

  return { status: "free" as const, delivery: null, lastLocationAt: null };
}

function deliveryRef(id: string | null, loadNumber: string | null) {
  return id !== null && loadNumber !== null ? { id, loadNumber } : null;
}
