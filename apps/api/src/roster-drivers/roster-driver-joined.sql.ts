import { sql } from "drizzle-orm";

import { rosterDrivers, users } from "@/core/database/schemas";

/**
 * Whether the driver has a Roadvant account under their roster email, so the
 * mobile app shows them requests. Without one they get the request by email
 * and must sign up first.
 */
export const rosterDriverHasJoined = sql<boolean>`EXISTS (SELECT 1 FROM ${users} WHERE lower(${users.email}) = ${rosterDrivers.email})`;
