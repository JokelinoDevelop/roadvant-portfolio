import { and, gte, lt, sql } from "drizzle-orm";
import type { SQL, SQLWrapper } from "drizzle-orm";

import { deliveries } from "@/core/database/schemas";

import { DETENTION_THRESHOLD_MINUTES } from "./analytics.constants";
import type { AnalyticsRange, TrendGranularity } from "./analytics.types";

/** Local midnight of a calendar date in the organization time zone. */
function startOfLocalDate(date: SQL, timeZone: string): SQL<Date> {
  return sql<Date>`(${date})::timestamp at time zone ${timeZone}::text`;
}

/** Completed deliveries whose completion falls in the range, on the org clock. */
export function completedInRange(
  range: AnalyticsRange,
  timeZone: string
): SQL | undefined {
  return and(
    // A literal, not a parameter: the planner must prove this matches the
    // partial index `deliveries_organization_completed_at_idx`.
    sql`${deliveries.status} = 'completed'`,
    gte(
      deliveries.completedAt,
      startOfLocalDate(sql`${range.from}::date`, timeZone)
    ),
    lt(
      deliveries.completedAt,
      startOfLocalDate(sql`${range.to}::date + 1`, timeZone)
    )
  );
}

/** Deliveries created in the range, on the org clock. */
export function createdInRange(
  range: AnalyticsRange,
  timeZone: string
): SQL | undefined {
  return and(
    gte(
      deliveries.createdAt,
      startOfLocalDate(sql`${range.from}::date`, timeZone)
    ),
    lt(
      deliveries.createdAt,
      startOfLocalDate(sql`${range.to}::date + 1`, timeZone)
    )
  );
}

/** Start date (YYYY-MM-DD) of the day or Monday-based week a completion falls in. */
export function completionBucket(
  granularity: TrendGranularity,
  timeZone: string
): SQL<string> {
  return sql<string>`to_char(date_trunc(${sql.raw(`'${granularity}'`)}, ${deliveries.completedAt} at time zone ${timeZone}::text), 'YYYY-MM-DD')`;
}

/** Stop timestamps the aggregates read, from a table or a CTE over it. */
type StopTimes = {
  arrivedAt: SQLWrapper;
  departedAt: SQLWrapper;
  appointmentEnd: SQLWrapper;
};

/** Aggregates over stops; each is a counting filter so groups stay additive. */
export function stopAggregates({
  arrivedAt,
  departedAt,
  appointmentEnd,
}: StopTimes) {
  const arrivedWithWindow = sql`${arrivedAt} is not null and ${appointmentEnd} is not null`;
  const dwelled = sql`${arrivedAt} is not null and ${departedAt} is not null`;
  const dwellInterval = sql`(${departedAt} - ${arrivedAt})`;

  return {
    onTime: sql<number>`(count(*) filter (where ${arrivedWithWindow} and ${arrivedAt} <= ${appointmentEnd}))::int`,
    late: sql<number>`(count(*) filter (where ${arrivedWithWindow} and ${arrivedAt} > ${appointmentEnd}))::int`,
    noData: sql<number>`(count(*) filter (where not (${arrivedWithWindow})))::int`,
    dwellSeconds: sql<number>`coalesce(sum(extract(epoch from ${dwellInterval})) filter (where ${dwelled}), 0)::float8`,
    dwellCount: sql<number>`(count(*) filter (where ${dwelled}))::int`,
    detentionCandidates: sql<number>`(count(*) filter (where ${dwelled} and ${dwellInterval} > ${DETENTION_THRESHOLD_MINUTES}::int * interval '1 minute'))::int`,
  };
}
