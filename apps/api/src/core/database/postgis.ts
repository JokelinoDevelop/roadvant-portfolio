import { sql } from "drizzle-orm";

import type { DatabaseService } from "./database.provider";

/** Raised at boot when the database lacks the PostGIS extension. */
export class PostgisMissingError extends Error {
  constructor() {
    super(
      "The PostGIS extension is not installed in the application database. " +
        'Run the migrations (they execute "CREATE EXTENSION postgis") on a ' +
        "PostgreSQL server that provides PostGIS."
    );

    this.name = "PostgisMissingError";
  }
}

/** Installed PostGIS version, or undefined when the extension is missing. */
export async function findPostgisVersion(
  database: DatabaseService
): Promise<string | undefined> {
  const rows = await database.execute<{ version: string }>(
    sql`select extversion as version from pg_extension where extname = 'postgis'`
  );

  return rows.rows[0]?.version;
}
