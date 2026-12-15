import { Module } from "@nestjs/common";
import { LoggerModule } from "nestjs-pino";
import { stdSerializers } from "pino-http";

import { env } from "@/env";

import { REDACTED_LOG_PATHS } from "./logger.constants";
import { redactRequestForLog } from "./redact-url";
import { assignRequestId } from "./request-id";

@Module({
  imports: [
    LoggerModule.forRoot({
      pinoHttp: {
        genReqId: assignRequestId,
        level: env.LOG_LEVEL,
        redact: { censor: "[redacted]", paths: REDACTED_LOG_PATHS },
        serializers: {
          req: (request) => redactRequestForLog(stdSerializers.req(request)),
        },
        transport:
          env.NODE_ENV === "production"
            ? undefined
            : {
                target: "pino-pretty",
              },
      },
    }),
  ],
})
export class CoreLoggerModule {}
