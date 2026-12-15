import { NestFactory } from "@nestjs/core";
import { NestExpressApplication } from "@nestjs/platform-express";
import { SwaggerModule } from "@nestjs/swagger";
import helmet from "helmet";
import { Logger } from "nestjs-pino";

import { AppModule } from "./app.module";
import { configureRouting } from "./common/bootstrap/configure-routing";
import { buildOpenApiDocument } from "./common/openapi/build-document";
import { env, trustProxy } from "./env";

async function bootstrap() {
  if (env.PROCESS_ROLE === "worker") {
    throw new Error(
      "The API cannot start with PROCESS_ROLE=worker; start dist/worker.js instead."
    );
  }

  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bodyParser: false, // Required for better auth
    bufferLogs: true,
  });

  configureRouting(app);

  app.enableShutdownHooks();

  // The document is generated at build time (`generate-openapi.ts`); serving
  // it from production would only map the API for strangers.
  if (env.NODE_ENV !== "production") {
    SwaggerModule.setup("api/swagger", app, buildOpenApiDocument(app));
  }

  app.use(
    helmet({
      contentSecurityPolicy: env.NODE_ENV === "production" ? undefined : false, // Disable CSP in development mode, api/auth/reference doesnt open bcs of that
    })
  );

  const allowedOrigins = env.ALLOWED_ORIGINS;

  app.enableCors({
    allowedHeaders:
      "Content-Type, Authorization, Idempotency-Key, X-Request-Id",
    // Lets the web client tell a replayed create from a fresh one, and quote
    // the request id in an error report.
    exposedHeaders: "Idempotent-Replayed, X-Request-Id",
    credentials: true,
    methods: "GET,HEAD,PUT,PATCH,POST,DELETE",
    origin: allowedOrigins,
  });

  app.useLogger(app.get(Logger));

  // Only the proxies named in TRUST_PROXY may set the visitor's address.
  app.set("trust proxy", trustProxy);

  await (env.NODE_ENV === "development"
    ? app.listen(env.API_PORT, env.DEV_BIND_HOST ?? "127.0.0.1")
    : app.listen(env.API_PORT));

  // Node closes idle keep-alive connections after 5 s by default. A proxy that
  // reuses one it believes open gets a reset and answers 502, so these must
  // exceed the idle timeout of whatever sits in front (load balancer,
  // kamal-proxy).
  const server = app.getHttpServer();
  server.keepAliveTimeout = 65_000;
  server.headersTimeout = 66_000;
}

bootstrap();
