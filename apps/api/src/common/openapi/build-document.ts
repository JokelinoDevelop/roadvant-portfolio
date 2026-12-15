import type { INestApplication } from "@nestjs/common";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { cleanupOpenApiDoc } from "nestjs-zod";

import { DEFAULT_API_VERSION } from "../bootstrap/configure-routing";

/**
 * The one definition of the OpenAPI document.
 *
 * Both the served Swagger UI (`main.ts`) and the spec written for the generated
 * client (`generate-openapi.ts`) go through here — previously each built its
 * own, and they had already drifted to different titles for the same API.
 *
 * `cleanupOpenApiDoc` is what resolves the Zod-derived schemas into the plain
 * OpenAPI the client generator expects, so it must wrap every use.
 */
export function buildOpenApiDocument(app: INestApplication) {
  const config = new DocumentBuilder()
    .setTitle("Roadvant API")
    .setDescription("HTTP API for the Roadvant application")
    .setVersion("1.0")
    .build();

  const document = SwaggerModule.createDocument(app, config, {
    operationIdFactory: toOperationId,
  });

  return cleanupOpenApiDoc(document);
}

/**
 * Names an operation, and through it the generated SDK method.
 *
 * Nest's default appends the route version, which would turn `Users.findAll`
 * into `Users.findAllV1` in the client — versioning the *method name* as well
 * as the path, for no benefit, and churning every call site on each bump. The
 * version is dropped while it is the default, and kept once a route opts into
 * a different one, where it is genuinely needed to keep operation ids unique.
 */
function toOperationId(
  controllerKey: string,
  methodKey: string,
  version?: string
) {
  const base = `${controllerKey}_${methodKey}`;
  // Nest hands this over already carrying the URI prefix (`v1`) for versioned
  // routes, but bare (`1`) on its fallback path — normalize before comparing.
  const normalized = version?.replace(/^v/u, "");

  return normalized && normalized !== DEFAULT_API_VERSION
    ? `${base}_v${normalized}`
    : base;
}
