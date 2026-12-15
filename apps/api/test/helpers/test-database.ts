import { createDatabase } from "@/core/database/database.provider";

/**
 * The tests' own connection for fixtures and assertions, separate from the
 * one the app under test creates. One per test file (Vitest isolates files);
 * the process ends with the file, which closes it.
 */
export const db = createDatabase();
