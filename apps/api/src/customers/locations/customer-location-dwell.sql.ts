import { sql } from "drizzle-orm";
import type { SQL } from "drizzle-orm";

/** Stays used for the typical dwell: the most recent ones, so the figure follows change. */
export const DWELL_SAMPLE_SIZE = 50;

/**
 * Recomputes the dwell figures of the facilities `locationFilter` selects
 * (alias `cl`), both stop types, in one statement. A stay is a closed
 * geofence visit, or for a stop without one (history from before detection,
 * tracking off) its recorded arrival to departure. Drive-bys are never
 * visits, so they never count. Shared by the write path and the backfill.
 */
export function refreshDwellStatement(locationFilter: SQL) {
  return sql`
    INSERT INTO customer_location_dwell
      (customer_location_id, organization_id, stop_type, visit_count, typical_dwell_minutes, updated_at)
    SELECT cl.id, cl.organization_id, kind.stop_type, figures.visit_count, figures.typical_minutes, now()
    FROM customer_locations cl
    CROSS JOIN (VALUES ('pickup'::delivery_stop_type), ('dropoff'::delivery_stop_type)) AS kind(stop_type)
    CROSS JOIN LATERAL (
      WITH stays AS (
        SELECT v.exited_at AS ended_at,
          extract(epoch FROM v.exited_at - v.entered_at) / 60 AS minutes
        FROM stop_visits v
        JOIN delivery_stops s ON s.id = v.stop_id
        WHERE v.customer_location_id = cl.id
          AND v.exited_at IS NOT NULL
          AND s.type = kind.stop_type
        UNION ALL
        SELECT s.departed_at, extract(epoch FROM s.departed_at - s.arrived_at) / 60
        FROM delivery_stops s
        WHERE s.customer_location_id = cl.id
          AND s.type = kind.stop_type
          AND s.archived_at IS NULL
          AND s.arrived_at IS NOT NULL
          AND s.departed_at IS NOT NULL
          AND NOT EXISTS (
            SELECT 1 FROM stop_visits v
            WHERE v.stop_id = s.id AND v.exited_at IS NOT NULL
          )
      )
      SELECT count(*)::int AS visit_count,
        (
          SELECT round(percentile_cont(0.5) WITHIN GROUP (ORDER BY recent.minutes))::int
          FROM (SELECT minutes FROM stays ORDER BY ended_at DESC LIMIT ${DWELL_SAMPLE_SIZE}) recent
        ) AS typical_minutes
      FROM stays
    ) figures
    WHERE ${locationFilter} AND figures.visit_count > 0
    ON CONFLICT (customer_location_id, stop_type) DO UPDATE SET
      visit_count = excluded.visit_count,
      typical_dwell_minutes = excluded.typical_dwell_minutes,
      updated_at = excluded.updated_at
  `;
}
