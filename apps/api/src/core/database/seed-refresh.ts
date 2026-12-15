import { eq, sql } from "drizzle-orm";

import { env } from "@/env";

import { cliDatabase as db } from "./cli-database";
import { organizations } from "./schemas/index";
import { assertSeedAllowed } from "./seed/config";
import {
  ORGANIZATION_AGE_HOURS,
  PRIMARY_ORGANIZATION_SLUG,
} from "./seed/organizations";

/**
 * Tables of runtime state the seed never writes (sign-in sessions and codes,
 * the phone's command log, push registrations, exports, idempotency
 * records); their times are real and stay as they are.
 */
const RUNTIME_TABLES = new Set([
  "sessions",
  "verifications",
  "delivery_tracking_commands",
  "push_tokens",
  "notification_deliveries",
  "organization_exports",
  "delivery_route_summaries",
  "idempotency_keys",
]);

/** An instant as `toISOString` writes it, as the seed stores them inside JSON. */
const ISO_INSTANT_PATTERN = String.raw`^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$`;

type ColumnRow = { table_name: string; column_name: string };

/**
 * When the seed ran: the seed founds the primary organization a fixed age
 * before its seed moment, and a refresh moves that date with everything else.
 */
async function findSeedMoment() {
  const [organization] = await db
    .select({ createdAt: organizations.createdAt })
    .from(organizations)
    .where(eq(organizations.slug, PRIMARY_ORGANIZATION_SLUG));

  if (!organization) {
    throw new Error(
      "This database has no seeded demo organization. Run pnpm db:seed first."
    );
  }

  return new Date(
    organization.createdAt.getTime() + ORGANIZATION_AGE_HOURS * 3_600_000
  );
}

async function columnsOfType(dataTypes: string[]) {
  const { rows } = await db.execute<ColumnRow>(sql`
    SELECT c.table_name, c.column_name
    FROM information_schema.columns c
    JOIN information_schema.tables t
      ON t.table_schema = c.table_schema AND t.table_name = c.table_name
    WHERE c.table_schema = 'public'
      AND t.table_type = 'BASE TABLE'
      AND c.is_generated = 'NEVER'
      AND c.data_type IN (${sql.join(
        dataTypes.map((type) => sql`${type}`),
        sql`, `
      )})
    ORDER BY c.table_name, c.column_name
  `);

  const byTable = new Map<string, string[]>();

  for (const row of rows) {
    if (!RUNTIME_TABLES.has(row.table_name)) {
      byTable.set(row.table_name, [
        ...(byTable.get(row.table_name) ?? []),
        row.column_name,
      ]);
    }
  }

  return byTable;
}

/** Top-level ISO instants inside a JSON object column, moved by `shift`. */
function shiftedJson(column: string, shift: ReturnType<typeof sql>) {
  const value = sql.identifier(column);

  return sql`(
    SELECT jsonb_object_agg(
      entry.key,
      CASE
        WHEN jsonb_typeof(entry.value) = 'string'
          AND entry.value #>> '{}' ~ ${ISO_INSTANT_PATTERN}
        THEN to_jsonb(to_char(
          ((entry.value #>> '{}')::timestamptz + ${shift}) AT TIME ZONE 'UTC',
          'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'
        ))
        ELSE entry.value
      END
    )
    FROM jsonb_each(${value}) entry
  )`;
}

function containsInstant(column: string) {
  const value = sql.identifier(column);

  return sql`jsonb_typeof(${value}) = 'object' AND EXISTS (
    SELECT 1 FROM jsonb_each_text(${value}) entry
    WHERE entry.value ~ ${ISO_INSTANT_PATTERN}
  )`;
}

/**
 * Moves every time in the seeded tables forward by the time since the seed
 * ran, in one transaction, so the demo reads as if it had just been seeded:
 * live trucks report now, today's windows are today. Rows keep their IDs,
 * and anything added since the seed moves by the same amount.
 */
async function refreshSeed() {
  assertSeedAllowed({
    demoPassword: env.SEED_DEMO_PASSWORD,
    nodeEnv: env.NODE_ENV,
    postgresSeeding: env.POSTGRES_SEEDING,
  });

  const seedMoment = await findSeedMoment();
  // Whole milliseconds, the precision every seeded time was written with.
  const shiftSeconds = Math.round(Date.now() - seedMoment.getTime()) / 1000;
  const shift = sql`make_interval(secs => ${shiftSeconds})`;

  const timestampColumns = await columnsOfType([
    "timestamp with time zone",
    "timestamp without time zone",
  ]);

  const jsonColumns = await columnsOfType(["jsonb"]);

  await db.transaction(async (tx) => {
    // One statement at a time: a transaction has a single connection.
    for (const [table, columns] of timestampColumns) {
      // oxlint-disable-next-line no-await-in-loop -- statements on one transaction run in sequence
      await tx.execute(sql`
        UPDATE ${sql.identifier(table)} SET ${sql.join(
          columns.map(
            (column) =>
              sql`${sql.identifier(column)} = ${sql.identifier(column)} + ${shift}`
          ),
          sql`, `
        )}
      `);
    }

    for (const [table, columns] of jsonColumns) {
      for (const column of columns) {
        // oxlint-disable-next-line no-await-in-loop -- statements on one transaction run in sequence
        await tx.execute(sql`
          UPDATE ${sql.identifier(table)}
          SET ${sql.identifier(column)} = ${shiftedJson(column, shift)}
          WHERE ${containsInstant(column)}
        `);
      }
    }
  });

  const columnCount = [...timestampColumns.values()].reduce(
    (total, columns) => total + columns.length,
    0
  );

  console.log(
    `Moved ${columnCount} time columns in ${timestampColumns.size} tables forward by ${(shiftSeconds / 3600).toFixed(2)} h; the seed moment is now.`
  );
}

async function runCli() {
  try {
    await refreshSeed();
  } catch (error) {
    process.exitCode = 1;
    console.error("Seed refresh failed:", error);
  } finally {
    try {
      await db.$client.end();
    } catch (cleanupError) {
      process.exitCode = 1;
      console.error("Could not close the database client:", cleanupError);
    }
  }
}

void runCli();
