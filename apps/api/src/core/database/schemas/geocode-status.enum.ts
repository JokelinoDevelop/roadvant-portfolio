import { pgEnum } from "drizzle-orm/pg-core";

/**
 * Where an address's coordinates stand, for stops and customer locations.
 * `pending` waits for the geocoding worker; `unresolved` means the address is
 * incomplete or matched nothing; `failed` means the geocoding service kept
 * erroring. Only `resolved` carries coordinates, and any address edit returns
 * the row to `pending`. The type keeps its original stop-only name in SQL.
 */
export const geocodeStatus = pgEnum("stop_geocode_status", [
  "pending",
  "resolved",
  "unresolved",
  "failed",
]);
