/// <reference types="node" />
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

import { drizzle } from "drizzle-orm/node-sqlite";
import { migrate } from "drizzle-orm/node-sqlite/migrator";

import { TRACKING_CONNECTION_PRAGMAS } from "./tracking-connection";

const migrationsFolder = path.join(import.meta.dirname, "drizzle");

/** Runs the production schema and migrations on a real, optionally file-backed SQLite database. */
export function openTestDatabase(filename = ":memory:") {
  const client = new DatabaseSync(filename);

  client.exec(TRACKING_CONNECTION_PRAGMAS);

  const db = drizzle({ client });

  migrate(db, { migrationsFolder });

  return { db, client, close: () => client.close() };
}
