import type { INestApplication } from "@nestjs/common";
import { reset } from "drizzle-seed";

import { AuthEmailProcessor } from "@/auth/auth-email.processor";
import { InitialAdminService } from "@/auth/initial-admin.service";
import * as schema from "@/core/database/schemas/index";
import { DriverCancellationEmailProcessor } from "@/deliveries/email/driver-cancellation-email.processor";
import { RequestEmailProcessor } from "@/deliveries/email/request-email.processor";

import { db } from "../../helpers/test-database";
import { redis } from "../../helpers/test-redis";

export async function resetE2eState(app: INestApplication): Promise<void> {
  // A queued email may still be writing to PostgreSQL after the HTTP request
  // returns. Pause the worker and wait for its active job before truncating.
  const requestWorker = app.get(RequestEmailProcessor).worker;
  const cancellationWorker = app.get(DriverCancellationEmailProcessor).worker;
  const authWorker = app.get(AuthEmailProcessor).worker;

  await Promise.all([
    requestWorker.pause(),
    authWorker.pause(),
    cancellationWorker.pause(),
  ]);

  try {
    await Promise.all([reset(db, schema), redis.flushdb()]);
    await app.get(InitialAdminService).onApplicationBootstrap();
  } finally {
    await Promise.all([
      requestWorker.resume(),
      authWorker.resume(),
      cancellationWorker.resume(),
    ]);
  }
}
