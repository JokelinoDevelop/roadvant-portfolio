import { VersioningType } from "@nestjs/common";
import type { INestApplication } from "@nestjs/common";

/**
 * The URL shape every route hangs off: `/api/v1/...`.
 *
 * Both the server (`main.ts`) and the spec generator (`generate-openapi.ts`)
 * call this, because the generated document records whatever prefix and
 * version are configured — set them in only one of the two and the client
 * would be generated against paths the server never serves.
 *
 * Better Auth is mounted as middleware rather than a controller, so it is not
 * versioned and stays at `/api/auth/...`.
 */
/** The version routes answer on when they don't ask for one. */
export const DEFAULT_API_VERSION = "1";

export function configureRouting(app: INestApplication) {
  app.setGlobalPrefix("api");

  app.enableVersioning({
    defaultVersion: DEFAULT_API_VERSION,
    type: VersioningType.URI,
  });
}
