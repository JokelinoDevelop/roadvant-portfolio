import type { INestApplication } from "@nestjs/common";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { Test } from "@nestjs/testing";
import type { TestingModuleBuilder } from "@nestjs/testing";

import { configureRouting } from "@/common/bootstrap/configure-routing";

export async function createE2eApp(
  configure?: (builder: TestingModuleBuilder) => void
): Promise<INestApplication> {
  const { AppModule } = await import("@/app.module");

  const builder = Test.createTestingModule({
    imports: [AppModule],
  });

  configure?.(builder);
  const moduleRef = await builder.compile();

  const app = moduleRef.createNestApplication<NestExpressApplication>({
    bodyParser: false,
  });

  configureRouting(app);
  // Listen once on loopback. Left unstarted, supertest listens on every
  // interface per request and then dials 127.0.0.1 — on macOS that port may
  // already belong to another app's loopback listener, which then answers
  // (an empty 404 or a reset connection) instead of this server.
  await app.listen(0, "127.0.0.1");

  return app;
}
