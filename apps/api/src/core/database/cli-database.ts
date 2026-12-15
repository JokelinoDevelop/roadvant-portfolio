import { createDatabase } from "./database.provider";

/**
 * The database connection of command-line scripts that run without Nest: the
 * seed and Better Auth's schema generation (`auth/auth.cli.ts`). The seed
 * closes it when it finishes; schema generation only reads the configuration
 * and never connects.
 */
export const cliDatabase = createDatabase();
