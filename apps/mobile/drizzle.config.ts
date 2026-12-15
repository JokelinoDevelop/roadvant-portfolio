import { defineConfig } from "drizzle-kit";

// Device-local tracking storage; migrations are bundled into the app, never pushed to a server.
export default defineConfig({
  dialect: "sqlite",
  driver: "expo",
  schema: "./src/features/driver/tracking/storage/tracking-db-schema.ts",
  out: "./src/features/driver/tracking/storage/drizzle",
});
