import "reflect-metadata";
import { writeFileSync } from "node:fs";
import path from "node:path";

import { NestFactory } from "@nestjs/core";

import { AppModule } from "./app.module";
import { configureRouting } from "./common/bootstrap/configure-routing";
import { buildOpenApiDocument } from "./common/openapi/build-document";

const outputPath = path.resolve(
  process.cwd(),
  "../../packages/api-client/openapi.json"
);

async function generateOpenApi() {
  const app = await NestFactory.create(AppModule, {
    bodyParser: false,
    logger: false,
  });

  // Must match `main.ts` exactly — the document records the prefix and version,
  // so any divergence generates a client for paths the server doesn't serve.
  configureRouting(app);

  const document = buildOpenApiDocument(app);

  writeFileSync(outputPath, `${JSON.stringify(document, null, 2)}\n`);

  await app.close();
  console.log(`OpenAPI spec written to ${outputPath}`);
  process.exit(0);
}

// oxlint-disable-next-line promise/prefer-await-to-callbacks promise/prefer-await-to-then unicorn/catch-error-name
generateOpenApi().catch((cause: unknown) => {
  console.error(cause);
  process.exit(1);
});
