import { and, eq, gt, inArray, isNull, lte, or, sql } from "drizzle-orm";

import {
  deliveries,
  deliveryStops,
  driverRequests,
} from "@/core/database/schemas";

export type DriverReadView =
  | "requests"
  | "expiring_soon"
  | "near_me"
  | "active"
  | "history";

/** The driver's current position, supplied only for the `near_me` view. */
export type DriverPosition = { latitude: number; longitude: number };

/** Mirrors the mobile "Expires in" badge threshold. */
const EXPIRING_SOON_MS = 24 * 60 * 60_000;

/** "Near me": a first pickup within 100 miles, a reasonable deadhead for a load. */
export const NEAR_ME_RADIUS_METERS = 160_934;

const EARTH_RADIUS_METERS = 6_371_000;

/**
 * Great-circle (haversine) distance from `position` to the delivery's first
 * pickup in plan order; null when that pickup has not been placed on the map.
 * `least` guards `asin` against float rounding just above 1 (antipodal points).
 */
export function firstPickupDistanceMeters({
  latitude,
  longitude,
}: DriverPosition) {
  return sql<number | null>`(
    select round(2 * ${EARTH_RADIUS_METERS} * asin(least(1, sqrt(
      power(sin(radians(${deliveryStops.latitude} - ${latitude}) / 2), 2) +
      cos(radians(${latitude})) * cos(radians(${deliveryStops.latitude})) *
      power(sin(radians(${deliveryStops.longitude} - ${longitude}) / 2), 2)
    ))))
    from ${deliveryStops}
    where ${deliveryStops.deliveryId} = ${deliveries.id}
      and ${deliveryStops.type} = 'pickup'
      and ${deliveryStops.archivedAt} is null
    order by ${deliveryStops.position}
    limit 1
  )`.mapWith((value) => (value === null ? null : Number(value)));
}

/**
 * `now` is the application clock, the same one decisions use, so a request
 * listed as open is also accepted as open.
 */
export function driverVisibility(
  userId: string,
  verifiedEmail: string | null,
  now: Date,
  view?: DriverReadView,
  position?: DriverPosition
) {
  const pending = and(
    eq(driverRequests.state, "pending"),
    eq(deliveries.status, "awaiting_driver"),
    verifiedEmail
      ? sql`lower(${driverRequests.email}) = ${verifiedEmail.toLowerCase()}`
      : sql`false`
  );

  const acceptedStatus = view === "history" ? "completed" : "active";

  const accepted = and(
    eq(driverRequests.state, "accepted"),
    eq(driverRequests.matchedUserId, userId),
    view === "active" || view === "history"
      ? eq(deliveries.status, acceptedStatus)
      : inArray(deliveries.status, ["active", "completed"])
  );

  // Expired offers leave the inbox at read time; detail still explains them.
  const unexpired = or(
    isNull(driverRequests.expiresAt),
    gt(driverRequests.expiresAt, now)
  );

  if (view === "requests") {
    return and(pending, unexpired);
  }

  if (view === "near_me") {
    // The DTO requires a position for this view; without one nothing is near.
    return position
      ? and(
          pending,
          unexpired,
          lte(firstPickupDistanceMeters(position), NEAR_ME_RADIUS_METERS)
        )
      : sql`false`;
  }

  if (view === "expiring_soon") {
    return and(
      pending,
      gt(driverRequests.expiresAt, now),
      lte(driverRequests.expiresAt, new Date(now.getTime() + EXPIRING_SOON_MS))
    );
  }

  if (view === "history") {
    // A load cancelled while the driver held it stays in their history, so
    // its read-only chat stays reachable.
    const cancelledWhileAssigned = and(
      eq(driverRequests.state, "revoked"),
      eq(driverRequests.matchedUserId, userId),
      eq(deliveries.status, "cancelled"),
      eq(deliveries.cancelledAssignmentId, driverRequests.id)
    );

    return or(accepted, cancelledWhileAssigned);
  }

  if (view === "active") {
    return accepted;
  }

  return or(pending, accepted);
}
