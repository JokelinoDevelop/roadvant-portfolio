import { TransactionHost } from "@nestjs-cls/transactional";
import { Injectable } from "@nestjs/common";
import { ARRIVAL_RADIUS_LIMITS } from "@roadvant/shared/geofence";
import { sql } from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import { distanceMeters, geographyPoint } from "@/core/database/geography";
import {
  deliveryStops,
  deliveryTrackingPoints,
  deliveryTrackingSessions,
  organizationZones,
} from "@/core/database/schemas";
import {
  insideArrivalArea,
  insideExitBoundary,
} from "@/geofences/arrival-area.sql";
import { GEOFENCE_THRESHOLDS } from "@/geofences/geofence.thresholds";

import type { FlaggedPoint } from "./geofence-evaluator";

/** The candidate stops of the containment query, as the SQL fragments read them. */
const candidate = {
  geoPosition: sql`candidate.geo_position`,
  arrivalRadiusMeters: sql`candidate.arrival_radius_meters`,
  arrivalOutline: sql`candidate.arrival_outline`,
};

/** The organization's zones near the page, as the same fragments read them. */
const zone = {
  geoPosition: sql`zone.geo_position`,
  arrivalRadiusMeters: sql`zone.arrival_radius_meters`,
  arrivalOutline: sql`zone.arrival_outline`,
};

const pagePoint = sql`page.point`;

/**
 * An index-friendly prefilter that every zone whose exit boundary contains
 * the point passes: an outline within its exit margin, or a circle center
 * within the largest circle exit boundary (5 km × 1.5).
 */
const zoneNearPage = sql`(
  (zone.arrival_outline IS NULL AND ST_DWithin(zone.geo_position, page.point, ${ARRIVAL_RADIUS_LIMITS.maxMeters * GEOFENCE_THRESHOLDS.circleExitFactor}::double precision))
  OR ST_DWithin(zone.arrival_outline, page.point, ${GEOFENCE_THRESHOLDS.outlineExitMarginMeters}::double precision)
)`;

type ContainmentRow = {
  sequence: string | number;
  captured_at: Date | string;
  received_at: Date | string;
  latitude: number;
  longitude: number;
  accuracy: number | null;
  inside_arrival: string[];
  inside_exit: string[];
  zone_inside_arrival: string[];
  zone_inside_exit: string[];
  route_distance: number | null;
};

/** A point flagged for stops, with the company zones that contain it too. */
export type ContainmentPoint = FlaggedPoint & {
  zoneInsideArrival: readonly string[];
  zoneInsideExit: readonly string[];
  /** Meters to the current leg's route; null without a current route. */
  routeDistanceMeters: number | null;
};

/**
 * The engine's one geometric question, answered by PostGIS: for each point
 * of a page, which stops and company zones contain it, and how far it is from
 * the route the truck should be on. Points have no spatial column or index;
 * they are read by the session/sequence index and turned into geography here.
 */
@Injectable()
export class ContainmentRepository {
  constructor(
    private readonly txHost: TransactionHost<DrizzleTransactionAdapter>
  ) {}

  /**
   * One page of a session's points after `afterSequence` (at most `limit`,
   * up to `throughSequence` when given), in sequence order, each with the
   * delivery's stops and the organization's active zones whose arrival area
   * and exit boundary contain it, and its distance to the current leg's
   * route. Stop candidates are the delivery's current stops with a position.
   */
  async findFlaggedPoints(input: {
    sessionId: string;
    organizationId: string;
    deliveryId: string;
    /** The next stop; the corridor counts only while it leads there. */
    nextStopId: string | null;
    afterSequence: number | null;
    throughSequence?: number;
    limit: number;
  }): Promise<ContainmentPoint[]> {
    const throughFilter =
      input.throughSequence === undefined
        ? sql``
        : sql`AND ${deliveryTrackingPoints.sequence} <= ${input.throughSequence}`;

    const rows = await this.txHost.tx.execute<ContainmentRow>(sql`
      WITH candidate AS MATERIALIZED (
        SELECT ${deliveryStops.id} AS id,
          ${deliveryStops.geoPosition} AS geo_position,
          ${deliveryStops.arrivalRadiusMeters} AS arrival_radius_meters,
          ${deliveryStops.arrivalOutline} AS arrival_outline
        FROM ${deliveryStops}
        WHERE ${deliveryStops.deliveryId} = ${input.deliveryId}
          AND ${deliveryStops.archivedAt} IS NULL
          AND ${deliveryStops.geoPosition} IS NOT NULL
      ),
      corridor AS MATERIALIZED (
        SELECT ${deliveryTrackingSessions.routePath} AS path
        FROM ${deliveryTrackingSessions}
        WHERE ${deliveryTrackingSessions.id} = ${input.sessionId}
          AND ${deliveryTrackingSessions.routePathStopId} = ${input.nextStopId}
      ),
      page AS (
        SELECT ${deliveryTrackingPoints.sequence} AS sequence,
          ${deliveryTrackingPoints.capturedAt} AS captured_at,
          ${deliveryTrackingPoints.receivedAt} AS received_at,
          ${deliveryTrackingPoints.latitude} AS latitude,
          ${deliveryTrackingPoints.longitude} AS longitude,
          ${deliveryTrackingPoints.accuracy} AS accuracy,
          ${geographyPoint(deliveryTrackingPoints.latitude, deliveryTrackingPoints.longitude)} AS point
        FROM ${deliveryTrackingPoints}
        WHERE ${deliveryTrackingPoints.sessionId} = ${input.sessionId}
          AND ${deliveryTrackingPoints.sequence} > ${input.afterSequence ?? -1}
          ${throughFilter}
        ORDER BY ${deliveryTrackingPoints.sequence}
        LIMIT ${input.limit}
      )
      SELECT page.sequence, page.captured_at, page.received_at,
        page.latitude, page.longitude, page.accuracy,
        ARRAY(
          SELECT candidate.id::text FROM candidate
          WHERE ${insideArrivalArea(candidate, pagePoint)}
        ) AS inside_arrival,
        ARRAY(
          SELECT candidate.id::text FROM candidate
          WHERE ${insideExitBoundary(candidate, pagePoint)}
        ) AS inside_exit,
        COALESCE(zones.inside_arrival, '{}') AS zone_inside_arrival,
        COALESCE(zones.inside_exit, '{}') AS zone_inside_exit,
        (
          SELECT ${distanceMeters(sql`corridor.path`, pagePoint)} FROM corridor
        ) AS route_distance
      FROM page
      LEFT JOIN LATERAL (
        SELECT
          array_agg(zone.id::text) FILTER (
            WHERE ${insideArrivalArea(zone, pagePoint)}
          ) AS inside_arrival,
          array_agg(zone.id::text) FILTER (
            WHERE ${insideExitBoundary(zone, pagePoint)}
          ) AS inside_exit
        FROM ${organizationZones} AS zone
        WHERE zone.organization_id = ${input.organizationId}
          AND zone.archived_at IS NULL
          AND ${zoneNearPage}
      ) AS zones ON TRUE
      ORDER BY page.sequence
    `);

    return rows.rows.map((row) => ({
      sessionId: input.sessionId,
      sequence: Number(row.sequence),
      capturedAt: new Date(row.captured_at),
      receivedAt: new Date(row.received_at),
      latitude: row.latitude,
      longitude: row.longitude,
      accuracy: row.accuracy,
      insideArrival: row.inside_arrival,
      insideExit: row.inside_exit,
      zoneInsideArrival: row.zone_inside_arrival,
      zoneInsideExit: row.zone_inside_exit,
      routeDistanceMeters:
        row.route_distance === null ? null : Number(row.route_distance),
    }));
  }
}
