import type { SQLiteAsyncDatabase } from "drizzle-orm/sqlite-core";

/** Any synchronous Drizzle SQLite database: expo-sqlite on devices, node:sqlite in tests. */
export type TrackingDb = SQLiteAsyncDatabase<"sync", unknown>;

// Per-connection settings; durability matters more than write throughput at ~1 fix/minute.
export const TRACKING_CONNECTION_PRAGMAS = `
PRAGMA journal_mode = WAL;
PRAGMA synchronous = FULL;
PRAGMA foreign_keys = ON;
`;
