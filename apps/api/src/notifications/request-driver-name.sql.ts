import type { SQLWrapper } from "drizzle-orm";
import { sql } from "drizzle-orm";

import { deliveries, rosterDrivers } from "@/core/database/schemas";

/**
 * The name the organization knows a request's driver by: the roster entry
 * with the request's email. Null for an email nobody on the roster has, so
 * the notification falls back to the address. Hand-qualified because Drizzle
 * renders bare column names in subqueries.
 */
export function requestDriverName(email: SQLWrapper) {
  return sql<string | null>`(
    SELECT rd.name FROM ${rosterDrivers} rd
    WHERE rd.organization_id = ${deliveries.organizationId}
      AND rd.email = lower(${email})
    LIMIT 1
  )`;
}
