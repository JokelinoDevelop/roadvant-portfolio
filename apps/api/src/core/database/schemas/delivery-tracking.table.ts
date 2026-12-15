import { sql } from "drizzle-orm";
import {
  bigint,
  check,
  doublePrecision,
  foreignKey,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import type { TrackingCommandData } from "@/deliveries/tracking/tracking-command.schema";

import { geographyLineStringColumn, geographyPointColumn } from "../geography";
import { users } from "./auth.table";
import { deliveries, driverRequests } from "./delivery.table";

export const trackingEndReason = pgEnum("tracking_end_reason", [
  "driver_stop",
  "completed",
  "driver_cancellation",
  "broker_action",
  "startup_failure",
  "authentication_loss",
  "permission_loss",
  "collection_failure",
  "device_recovery",
]);

export const deliveryTrackingSessions = pgTable(
  "delivery_tracking_sessions",
  {
    // The phone persists this client-generated UUID before starting online.
    id: uuid().primaryKey(),
    organizationId: uuid("organization_id").notNull(),
    deliveryId: uuid("delivery_id").notNull(),
    requestId: uuid("request_id").notNull(),
    driverId: uuid("driver_id")
      .notNull()
      .references(() => users.id),
    installationId: uuid("installation_id").notNull(),
    serverStartedAt: timestamp("server_started_at", {
      withTimezone: true,
    }).notNull(),
    clientStartedAt: timestamp("client_started_at", {
      withTimezone: true,
    }).notNull(),
    endedAt: timestamp("ended_at", { withTimezone: true }),
    clientStoppedAt: timestamp("client_stopped_at", { withTimezone: true }),
    endReason: trackingEndReason("end_reason"),
    stopReceivedAt: timestamp("stop_received_at", { withTimezone: true }),
    /**
     * Driving route from a recent point to the next stop, refreshed by a
     * background job at most every few minutes and stored all or nothing.
     * `remainingStopId` and its coordinates are the stop it describes and
     * `remainingPointAt` the capture time of the point it started from;
     * readers hide it once the stop or its location changes or the point
     * grows old.
     */
    remainingDistanceMeters: integer("remaining_distance_meters"),
    remainingDurationSeconds: integer("remaining_duration_seconds"),
    remainingStopId: uuid("remaining_stop_id"),
    remainingStopLatitude: doublePrecision("remaining_stop_latitude"),
    remainingStopLongitude: doublePrecision("remaining_stop_longitude"),
    remainingPointAt: timestamp("remaining_point_at", { withTimezone: true }),
    /**
     * A stop the driver was seen dwelling at and has since driven far from
     * without tapping arrival, with the capture time of the point that check
     * ran on. A hint that progress taps are behind; independent of routing.
     */
    unmarkedVisitStopId: uuid("unmarked_visit_stop_id"),
    unmarkedVisitPointAt: timestamp("unmarked_visit_point_at", {
      withTimezone: true,
    }),
    /**
     * Geofence evaluation progress: the highest point sequence evaluated, and
     * the lowest sequence that arrived at or below it since (a late upload
     * the next evaluation must replay). See `deliveries/geofencing`.
     */
    geofenceCursorSequence: bigint("geofence_cursor_sequence", {
      mode: "number",
    }),
    geofenceRewindSequence: bigint("geofence_rewind_sequence", {
      mode: "number",
    }),
    /**
     * The route of the current leg (to `routePathStopId`), stored when the
     * leg's first route is computed and kept until the next stop changes, so
     * a truck straying from it can be noticed. `routeOffSince` is the capture
     * time of the first point of the current stretch beyond the corridor
     * (null while on route or without a current route). See `geofencing`.
     */
    routePath: geographyLineStringColumn("route_path"),
    routePathStopId: uuid("route_path_stop_id"),
    routeOffSince: timestamp("route_off_since", { withTimezone: true }),
    /**
     * The current stationary stretch away from every stop and company zone,
     * stored all or nothing: since when, where it started, and the capture
     * time of its latest point. Readers show "Stopped N min" from it. See
     * `geofencing/stopped-en-route.ts`.
     */
    stationarySince: timestamp("stationary_since", { withTimezone: true }),
    stationaryLatitude: doublePrecision("stationary_latitude"),
    stationaryLongitude: doublePrecision("stationary_longitude"),
    stationaryPointAt: timestamp("stationary_point_at", {
      withTimezone: true,
    }),
    /**
     * The newest accepted point the geofence engine evaluated, and its
     * capture time; never moved back to an older point by a late upload.
     * Spares readers a scan of the points for "where is the truck now".
     */
    /**
     * When a silent wake-up push was last sent to the driver's phone for this
     * session (see `tracking/wake`); rate-limits wakes across API instances.
     */
    lastWakeSentAt: timestamp("last_wake_sent_at", { withTimezone: true }),
    lastPosition: geographyPointColumn("last_position"),
    lastPositionAt: timestamp("last_position_at", { withTimezone: true }),
    receivedAt: timestamp("received_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    foreignKey({
      name: "tracking_sessions_delivery_organization_fk",
      columns: [table.organizationId, table.deliveryId],
      foreignColumns: [deliveries.organizationId, deliveries.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "tracking_sessions_assignment_driver_fk",
      columns: [table.requestId, table.deliveryId, table.driverId],
      foreignColumns: [
        driverRequests.id,
        driverRequests.deliveryId,
        driverRequests.matchedUserId,
      ],
    }),
    uniqueIndex("tracking_sessions_one_open_per_driver_uidx")
      .on(table.driverId)
      .where(sql`${table.endedAt} IS NULL`),
    index("tracking_sessions_delivery_start_id_idx").on(
      table.deliveryId,
      table.serverStartedAt,
      table.id
    ),
    index("tracking_sessions_request_idx").on(table.requestId),
    check(
      "tracking_sessions_remaining_distance_nonnegative_check",
      sql`${table.remainingDistanceMeters} IS NULL OR ${table.remainingDistanceMeters} >= 0`
    ),
    check(
      "tracking_sessions_remaining_duration_nonnegative_check",
      sql`${table.remainingDurationSeconds} IS NULL OR ${table.remainingDurationSeconds} >= 0`
    ),
    check(
      "tracking_sessions_remaining_route_complete_check",
      sql`num_nulls(${table.remainingDistanceMeters}, ${table.remainingDurationSeconds}, ${table.remainingStopId}, ${table.remainingStopLatitude}, ${table.remainingStopLongitude}, ${table.remainingPointAt}) IN (0, 6)`
    ),
    check(
      "tracking_sessions_route_path_complete_check",
      sql`(${table.routePath} IS NULL) = (${table.routePathStopId} IS NULL)`
    ),
    check(
      "tracking_sessions_last_position_complete_check",
      sql`(${table.lastPosition} IS NULL) = (${table.lastPositionAt} IS NULL)`
    ),
    check(
      "tracking_sessions_stationary_complete_check",
      sql`num_nulls(${table.stationarySince}, ${table.stationaryLatitude}, ${table.stationaryLongitude}, ${table.stationaryPointAt}) IN (0, 4)`
    ),
    check(
      "tracking_sessions_unmarked_visit_complete_check",
      sql`(${table.unmarkedVisitStopId} IS NULL) = (${table.unmarkedVisitPointAt} IS NULL)`
    ),
    check(
      "tracking_sessions_closure_check",
      sql`(${table.endedAt} IS NULL AND ${table.endReason} IS NULL) OR (${table.endedAt} IS NOT NULL AND ${table.endReason} IS NOT NULL AND ${table.endedAt} >= ${table.serverStartedAt})`
    ),
  ]
);

export const deliveryTrackingPoints = pgTable(
  "delivery_tracking_points",
  {
    id: uuid().defaultRandom().primaryKey(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => deliveryTrackingSessions.id, { onDelete: "cascade" }),
    sequence: bigint({ mode: "number" }).notNull(),
    clientCapturedAt: timestamp("client_captured_at", {
      withTimezone: true,
    }).notNull(),
    capturedAt: timestamp("captured_at", { withTimezone: true }).notNull(),
    receivedAt: timestamp("received_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    latitude: doublePrecision().notNull(),
    longitude: doublePrecision().notNull(),
    accuracy: doublePrecision(),
  },
  (table) => [
    uniqueIndex("tracking_points_session_sequence_uidx").on(
      table.sessionId,
      table.sequence
    ),
    index("tracking_points_session_capture_id_idx").on(
      table.sessionId,
      table.capturedAt,
      table.id
    ),
    check(
      "tracking_points_sequence_check",
      sql`${table.sequence} BETWEEN 0 AND 9007199254740991`
    ),
    check(
      "tracking_points_coordinates_check",
      sql`${table.latitude} BETWEEN -90 AND 90 AND ${table.longitude} BETWEEN -180 AND 180`
    ),
    check(
      "tracking_points_accuracy_check",
      sql`${table.accuracy} IS NULL OR (${table.accuracy} >= 0 AND ${table.accuracy} < 'Infinity'::float8)`
    ),
  ]
);

export const deliveryTrackingCommands = pgTable(
  "delivery_tracking_commands",
  {
    actorId: uuid("actor_id")
      .notNull()
      .references(() => users.id),
    commandId: uuid("command_id").notNull(),
    operation: text().notNull(),
    subjectId: uuid("subject_id").notNull(),
    payload: jsonb().$type<TrackingCommandData>().notNull(),
    outcome: jsonb().$type<TrackingCommandData>(),
    receivedAt: timestamp("received_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
  },
  (table) => [
    primaryKey({ columns: [table.actorId, table.commandId] }),
    check(
      "tracking_commands_completion_check",
      sql`(${table.outcome} IS NULL) = (${table.completedAt} IS NULL)`
    ),
  ]
);

export type DeliveryTrackingSession =
  typeof deliveryTrackingSessions.$inferSelect;

export type DeliveryTrackingSessionInsert =
  typeof deliveryTrackingSessions.$inferInsert;

export type DeliveryTrackingPointInsert =
  typeof deliveryTrackingPoints.$inferInsert;

export type DeliveryTrackingCommand =
  typeof deliveryTrackingCommands.$inferSelect;

export type DeliveryTrackingCommandInsert =
  typeof deliveryTrackingCommands.$inferInsert;
