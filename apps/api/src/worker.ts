import { NestFactory } from "@nestjs/core";
import { Logger } from "nestjs-pino";

import { AppModule } from "./app.module";
import { env } from "./env";

/**
 * The worker process: the same build and module graph as the API, started
 * without an HTTP server. It runs the queue processors and scheduled jobs
 * (`workerProviders`). Run it with `PROCESS_ROLE=worker`, and the API with
 * `PROCESS_ROLE=api`, to scale or deploy them apart.
 */
async function bootstrap() {
  if (env.PROCESS_ROLE === "api") {
    throw new Error(
      "The worker cannot start with PROCESS_ROLE=api; use worker or all."
    );
  }

  const app = await NestFactory.createApplicationContext(AppModule, {
    bufferLogs: true,
  });

  app.useLogger(app.get(Logger));
  app.enableShutdownHooks();
}

bootstrap();
