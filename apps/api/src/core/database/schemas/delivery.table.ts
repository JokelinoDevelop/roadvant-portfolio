import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  doublePrecision,
  foreignKey,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import type { AnyPgColumn } from "drizzle-orm/pg-core";

import { geographyPointColumn, geographyPolygonColumn } from "../geography";
import { organizations, users } from "./auth.table";
import { carriers } from "./carrier.table";
import { customerLocations } from "./customer-location.table";
import { customers } from "./customer.table";
import { geocodeStatus } from "./geocode-status.enum";
import { rosterDrivers } from "./roster-driver.table";

export const deliveryStatus = pgEnum("delivery_status", [
  "draft",
  "awaiting_driver",
  "active",
  "completed",
  "cancelled",
]);

export const equipmentType = pgEnum("equipment_type", [
  "dry_van",
  "reefer",
  "flatbed",
  "step_deck",
  "power_only",
  "other",
]);

export const deliveryStopType = pgEnum("delivery_stop_type", [
  "pickup",
  "dropoff",
]);

export const driverRequestState = pgEnum("driver_request_state", [
  "pending",
  "accepted",
  "declined",
  "revoked",
  "cancelled",
]);

export const requestEmailDispatchStatus = pgEnum(
  "request_email_dispatch_status",
  ["queued", "sending", "sent", "failed", "suppressed"]
);

export const stopMilestoneType = pgEnum("stop_milestone_type", [
  "arrival",
  "departure",
]);

/** Who or what recorded a milestone time. `detected` comes from a geofence visit. */
export const milestoneSource = pgEnum("milestone_source", [
  "driver",
  "broker",
  "detected",
]);

export const deliveries = pgTable(
  "deliveries",
  {
    id: uuid().defaultRandom().primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    customerId: uuid("customer_id").notNull(),
    loadNumber: text("load_number").notNull(),
    customerReference: text("customer_reference"),
    carrierReference: text("carrier_reference"),
    notes: text(),
    /** The customer's rate in US cents; null when the broker has not set one. */
    rateCents: integer("rate_cents"),
    /** The hired carrier; null when the organization moves the load itself. */
    carrierId: uuid("carrier_id"),
    /**
     * The organization's own driver who runs the load; null when it is
     * brokered to a carrier or not planned yet. Never set with `carrierId`.
     */
    rosterDriverId: uuid("roster_driver_id"),
    /** What the broker pays the carrier, in US cents. Margin is derived, never stored. */
    carrierRateCents: integer("carrier_rate_cents"),
    /**
     * What the organization pays its own driver for the load, in US cents;
     * null when not set. Margin on a load run by a roster driver is the
     * customer's rate minus this.
     */
    driverPayCents: integer("driver_pay_cents"),
    /**
     * The carrier's detention terms when it was assigned, like a rate
     * confirmation: later edits to the carrier's defaults never change a
     * booked load. Null mirrors the customer's rules.
     */
    carrierDetentionFreeMinutes: integer("carrier_detention_free_minutes"),
    carrierDetentionRateCents: integer("carrier_detention_rate_cents"),
    /** Unit numbers painted on the equipment, entered by the broker or the driver. */
    truckNumber: text("truck_number"),
    trailerNumber: text("trailer_number"),
    /** Structured load details; all optional and never parsed from notes. */
    equipmentType: equipmentType("equipment_type"),
    trailerLengthFt: integer("trailer_length_ft"),
    weightLb: integer("weight_lb"),
    palletCount: integer("pallet_count"),
    /**
     * Driving distance through the stops in plan order, from the routing
     * service. Valid only while `drivingDistanceRouteKey` matches the current
     * stops; null when unknown or the service failed.
     */
    drivingDistanceMeters: integer("driving_distance_meters"),
    /** Per-leg distances for the same route, one per consecutive stop pair. */
    drivingLegDistancesMeters: integer("driving_leg_distances_meters").array(),
    /** The provider's drive time for the same route, without traffic. */
    drivingDurationSeconds: integer("driving_duration_seconds"),
    drivingDistanceRouteKey: text("driving_distance_route_key"),
    status: deliveryStatus().default("draft").notNull(),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    completedBy: uuid("completed_by").references(() => users.id),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    cancelledBy: uuid("cancelled_by").references(() => users.id),
    /**
     * Until when a dispatcher set the load aside in Needs attention; null or
     * past means it counts again.
     */
    attentionSnoozedUntil: timestamp("attention_snoozed_until", {
      withTimezone: true,
    }),
    /**
     * The accepted assignment that cancelling revoked, if any. Its driver
     * keeps read-only access to the delivery's chat; null when no driver held
     * the load.
     */
    cancelledAssignmentId: uuid("cancelled_assignment_id").references(
      // oxlint-disable-next-line eslint/no-use-before-define -- Requests reference deliveries too; Drizzle resolves this lazy reference after both tables exist.
      (): AnyPgColumn => driverRequests.id,
      { onDelete: "set null" }
    ),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    foreignKey({
      name: "deliveries_organization_customer_fk",
      columns: [table.organizationId, table.customerId],
      foreignColumns: [customers.organizationId, customers.id],
    }).onDelete("no action"),
    foreignKey({
      name: "deliveries_organization_carrier_fk",
      columns: [table.organizationId, table.carrierId],
      foreignColumns: [carriers.organizationId, carriers.id],
    }).onDelete("no action"),
    index("deliveries_organization_carrier_idx")
      .on(table.organizationId, table.carrierId)
      .where(sql`${table.carrierId} IS NOT NULL`),
    foreignKey({
      name: "deliveries_organization_roster_driver_fk",
      columns: [table.organizationId, table.rosterDriverId],
      foreignColumns: [rosterDrivers.organizationId, rosterDrivers.id],
    }).onDelete("no action"),
    index("deliveries_organization_roster_driver_idx")
      .on(table.organizationId, table.rosterDriverId)
      .where(sql`${table.rosterDriverId} IS NOT NULL`),
    uniqueIndex("deliveries_organization_id_uidx").on(
      table.organizationId,
      table.id
    ),
    index("deliveries_organization_customer_idx").on(
      table.organizationId,
      table.customerId
    ),
    uniqueIndex("deliveries_organization_load_number_uidx").on(
      table.organizationId,
      table.loadNumber
    ),
    index("deliveries_organization_created_at_idx").on(
      table.organizationId,
      table.createdAt
    ),
    // The notification detector pages through every open delivery by id.
    index("deliveries_open_id_idx")
      .on(table.id)
      .where(sql`${table.status} IN ('awaiting_driver', 'active')`),
    // Analytics reads completed deliveries of one organization by completion date.
    index("deliveries_organization_completed_at_idx")
      .on(table.organizationId, table.completedAt)
      .where(sql`${table.status} = 'completed'`),
    // A load is either brokered to a carrier or run by an own driver.
    check(
      "deliveries_one_assignee_check",
      sql`${table.carrierId} IS NULL OR ${table.rosterDriverId} IS NULL`
    ),
    check(
      "deliveries_rate_cents_nonnegative_check",
      sql`${table.rateCents} IS NULL OR ${table.rateCents} >= 0`
    ),
    check(
      "deliveries_carrier_detention_terms_check",
      sql`(${table.carrierDetentionFreeMinutes} IS NULL OR ${table.carrierDetentionFreeMinutes} >= 0) AND (${table.carrierDetentionRateCents} IS NULL OR ${table.carrierDetentionRateCents} >= 0)`
    ),
    check(
      "deliveries_carrier_rate_cents_nonnegative_check",
      sql`${table.carrierRateCents} IS NULL OR ${table.carrierRateCents} >= 0`
    ),
    check(
      "deliveries_driver_pay_cents_nonnegative_check",
      sql`${table.driverPayCents} IS NULL OR ${table.driverPayCents} >= 0`
    ),
    check(
      "deliveries_equipment_numbers_check",
      sql`(${table.truckNumber} IS NULL OR length(btrim(${table.truckNumber})) BETWEEN 1 AND 20) AND (${table.trailerNumber} IS NULL OR length(btrim(${table.trailerNumber})) BETWEEN 1 AND 20)`
    ),
    check(
      "deliveries_trailer_length_ft_positive_check",
      sql`${table.trailerLengthFt} IS NULL OR ${table.trailerLengthFt} > 0`
    ),
    check(
      "deliveries_weight_lb_positive_check",
      sql`${table.weightLb} IS NULL OR ${table.weightLb} > 0`
    ),
    check(
      "deliveries_pallet_count_positive_check",
      sql`${table.palletCount} IS NULL OR ${table.palletCount} > 0`
    ),
  ]
);

export const deliveryStops = pgTable(
  "delivery_stops",
  {
    id: uuid().defaultRandom().primaryKey(),
    deliveryId: uuid("delivery_id")
      .notNull()
      .references(() => deliveries.id, { onDelete: "cascade" }),
    position: integer().notNull(),
    type: deliveryStopType().notNull(),
    locationName: text("location_name"),
    street: text(),
    city: text(),
    region: text(),
    postalCode: text("postal_code"),
    country: text(),
    timeZone: text("time_zone").notNull(),
    appointmentStart: timestamp("appointment_start", { withTimezone: true }),
    appointmentEnd: timestamp("appointment_end", { withTimezone: true }),
    instructions: text(),
    /**
     * The customer location the stop was planned from. The stop keeps its own
     * copy of the address, so editing or archiving the location never changes it.
     */
    customerLocationId: uuid("customer_location_id").references(
      () => customerLocations.id,
      { onDelete: "set null" }
    ),
    latitude: doublePrecision(),
    longitude: doublePrecision(),
    geocodeStatus: geocodeStatus("geocode_status").default("pending").notNull(),
    /**
     * The coordinates as a PostGIS point, generated from latitude/longitude
     * (which stay the source of truth). Null until geocoded.
     */
    geoPosition: geographyPointColumn("geo_position").generatedAlwaysAs(
      sql`CASE WHEN latitude IS NULL OR longitude IS NULL THEN NULL ELSE ST_SetSRID(ST_MakePoint(longitude, latitude), 4326)::geography END`
    ),
    /** Arrival circle radius; null means the default radius. Copied from the saved location when picked. */
    arrivalRadiusMeters: integer("arrival_radius_meters"),
    /** Arrival area drawn around the facility; replaces the circle when set. */
    arrivalOutline: geographyPolygonColumn("arrival_outline"),
    arrivedAt: timestamp("arrived_at", { withTimezone: true }),
    departedAt: timestamp("departed_at", { withTimezone: true }),
    /**
     * Who recorded the current arrival and departure times. Every write sets
     * it; a time without one predates sources and reads as a person's entry.
     */
    arrivalSource: milestoneSource("arrival_source"),
    departureSource: milestoneSource("departure_source"),
    /**
     * The stop visit a detected time rests on, as evidence. No foreign key
     * (it would make the schema modules import each other): only confirmed
     * visits are linked, and those are deleted only with the delivery.
     */
    arrivalVisitId: uuid("arrival_visit_id"),
    departureVisitId: uuid("departure_visit_id"),
    /**
     * Geofence warnings for Needs attention, cleared when the broker corrects
     * or dismisses them: the driver tapped arrival far from the stop, and the
     * truck stayed at this stop while another was next.
     */
    arrivalFarFromStopAt: timestamp("arrival_far_from_stop_at", {
      withTimezone: true,
    }),
    visitedOutOfOrderAt: timestamp("visited_out_of_order_at", {
      withTimezone: true,
    }),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex("delivery_stops_current_position_uidx")
      .on(table.deliveryId, table.position)
      .where(sql`${table.archivedAt} IS NULL`),
    index("delivery_stops_delivery_idx").on(table.deliveryId),
    index("delivery_stops_customer_location_idx").on(table.customerLocationId),
    index("delivery_stops_geocode_pending_idx")
      .on(table.updatedAt)
      .where(
        sql`${table.geocodeStatus} = 'pending' AND ${table.archivedAt} IS NULL`
      ),
    check(
      "delivery_stops_coordinates_resolved_check",
      sql`(${table.geocodeStatus} = 'resolved') = (${table.latitude} IS NOT NULL AND ${table.longitude} IS NOT NULL) AND (${table.latitude} IS NULL) = (${table.longitude} IS NULL)`
    ),
    check(
      "delivery_stops_coordinates_range_check",
      sql`(${table.latitude} IS NULL OR ${table.latitude} BETWEEN -90 AND 90) AND (${table.longitude} IS NULL OR ${table.longitude} BETWEEN -180 AND 180)`
    ),
    check(
      "delivery_stops_arrival_radius_check",
      sql`${table.arrivalRadiusMeters} IS NULL OR ${table.arrivalRadiusMeters} BETWEEN 50 AND 5000`
    ),
    check(
      "delivery_stops_position_nonnegative_check",
      sql`${table.position} >= 0`
    ),
    check(
      "delivery_stops_appointment_order_check",
      sql`${table.appointmentStart} IS NULL OR ${table.appointmentEnd} IS NULL OR ${table.appointmentEnd} > ${table.appointmentStart}`
    ),
    check(
      "delivery_stops_milestone_order_check",
      sql`${table.arrivedAt} IS NULL OR ${table.departedAt} IS NULL OR ${table.departedAt} >= ${table.arrivedAt}`
    ),
  ]
);

export const driverRequests = pgTable(
  "driver_requests",
  {
    id: uuid().defaultRandom().primaryKey(),
    deliveryId: uuid("delivery_id")
      .notNull()
      .references(() => deliveries.id, { onDelete: "cascade" }),
    email: text().notNull(),
    matchedUserId: uuid("matched_user_id").references(() => users.id),
    state: driverRequestState().default("pending").notNull(),
    senderId: uuid("sender_id")
      .notNull()
      .references(() => users.id),
    /**
     * The load's carrier and its detention terms when the request was sent:
     * whose driver this is. Detention owed for a stop goes to the carrier of
     * the request that was accepted when the truck arrived.
     */
    carrierId: uuid("carrier_id").references(() => carriers.id),
    carrierDetentionFreeMinutes: integer("carrier_detention_free_minutes"),
    carrierDetentionRateCents: integer("carrier_detention_rate_cents"),
    sentAt: timestamp("sent_at", { withTimezone: true }).defaultNow().notNull(),
    /** After this instant a pending request can no longer be decided; null never expires. */
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    /** When the driver first opened the request; null while unseen. */
    seenAt: timestamp("seen_at", { withTimezone: true }),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }),
    acceptedBy: uuid("accepted_by").references(() => users.id),
    startedAt: timestamp("started_at", { withTimezone: true }),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    cancelledBy: uuid("cancelled_by").references(() => users.id),
    declinedAt: timestamp("declined_at", { withTimezone: true }),
    declinedBy: uuid("declined_by").references(() => users.id),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    revokedBy: uuid("revoked_by").references(() => users.id),
    transitionedBy: uuid("transitioned_by").references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex("driver_requests_one_active_per_delivery_uidx")
      .on(table.deliveryId)
      .where(sql`${table.state} IN ('pending', 'accepted')`),
    index("driver_requests_matched_user_idx").on(table.matchedUserId),
    // Latest request per delivery, for list rows and Needs attention.
    index("driver_requests_delivery_created_idx").on(
      table.deliveryId,
      table.createdAt
    ),
    uniqueIndex("driver_requests_assignment_identity_uidx").on(
      table.id,
      table.deliveryId,
      table.matchedUserId
    ),
    check(
      "driver_requests_expiry_after_send_check",
      sql`${table.expiresAt} IS NULL OR ${table.expiresAt} > ${table.sentAt}`
    ),
  ]
);

export const requestEmailDispatches = pgTable(
  "request_email_dispatches",
  {
    id: uuid().defaultRandom().primaryKey(),
    requestId: uuid("request_id")
      .notNull()
      .references(() => driverRequests.id, { onDelete: "cascade" }),
    status: requestEmailDispatchStatus().default("queued").notNull(),
    attemptCount: integer("attempt_count").default(0).notNull(),
    lastAttemptAt: timestamp("last_attempt_at", { withTimezone: true }),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    claimExpiresAt: timestamp("claim_expires_at", { withTimezone: true }),
    failureSummary: text("failure_summary"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    index("request_email_dispatches_request_created_idx").on(
      table.requestId,
      table.createdAt
    ),
  ]
);

export const stopMilestoneHistory = pgTable(
  "stop_milestone_history",
  {
    id: uuid().defaultRandom().primaryKey(),
    stopId: uuid("stop_id")
      .notNull()
      .references(() => deliveryStops.id, { onDelete: "restrict" }),
    milestone: stopMilestoneType().notNull(),
    oldValue: timestamp("old_value", { withTimezone: true }),
    newValue: timestamp("new_value", { withTimezone: true }),
    actorId: uuid("actor_id")
      .notNull()
      .references(() => users.id),
    occurredAt: timestamp("occurred_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    isBrokerCorrection: boolean("is_broker_correction")
      .default(false)
      .notNull(),
    /** Detected rows carry the session's driver as the actor. */
    source: milestoneSource().notNull(),
  },
  (table) => [
    index("stop_milestone_history_stop_occurred_idx").on(
      table.stopId,
      table.occurredAt
    ),
  ]
);

export type Delivery = typeof deliveries.$inferSelect;

export type DeliveryInsert = typeof deliveries.$inferInsert;

export type DeliveryStop = typeof deliveryStops.$inferSelect;

export type DeliveryStopInsert = typeof deliveryStops.$inferInsert;

export type DriverRequest = typeof driverRequests.$inferSelect;

export type DriverRequestInsert = typeof driverRequests.$inferInsert;

export type RequestEmailDispatch = typeof requestEmailDispatches.$inferSelect;

export type StopMilestoneHistory = typeof stopMilestoneHistory.$inferSelect;

export type StopMilestoneHistoryInsert =
  typeof stopMilestoneHistory.$inferInsert;
