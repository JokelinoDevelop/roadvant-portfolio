import { defineConfig } from "drizzle-kit";

import { env } from "@/env";

export default defineConfig({
  dbCredentials: {
    url: env.POSTGRES_URL,
  },
  dialect: "postgresql",
  // PostGIS owns spatial_ref_sys and its views; keep them out of diffs.
  extensionsFilters: ["postgis"],
  out: "./drizzle",
  // The app's tables are all in `public`. `nest_outbox` belongs to the outbox
  // store (created by its own migration); without this filter push and
  // generate would offer to drop it.
  schemaFilter: ["public"],
  schema: "./src/core/database/schemas/index.ts",
  verbose: true,
});
