import type { INestApplication } from "@nestjs/common";
import { eq } from "drizzle-orm";
import request from "supertest";

import { DATABASE_CONNECTION } from "@/core/database/database.provider";
import type { DatabaseService } from "@/core/database/database.provider";
import {
  deliveryTrackingPoints,
  deliveryTrackingSessions,
} from "@/core/database/schemas";
import { REDIS_CONNECTION } from "@/core/redis/redis.provider";
import type { RedisService } from "@/core/redis/redis.provider";

import { db } from "../../../helpers/test-database";
import {
  createTrackingAssignment,
  insertTrackingSession,
} from "../../../integration/deliveries/tracking/tracking.fixtures";
import { createE2eApp } from "../../helpers/app-harness";
import { resetE2eState } from "../../helpers/reset-state";

describe("health (e2e)", () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createE2eApp();
  });

  afterAll(async () => {
    await app.close();
  });

  it("reports liveness without authentication", async () => {
    const response = await request(app.getHttpServer())
      .get("/api/health")
      .expect(200);

    expect(response.body).toEqual({ status: "ok" });
  });

  it("reports PostgreSQL (with PostGIS) and Redis readiness", async () => {
    const response = await request(app.getHttpServer())
      .get("/api/health/ready")
      .expect(200);

    expect(response.body).toMatchObject({
      info: {
        database: { postgis: expect.any(String), status: "up" },
        redis: { status: "up" },
      },
      status: "ok",
    });
  });

  it("answers 503 without the error's text when dependencies fail", async () => {
    const internals = "connect ECONNREFUSED 10.0.0.12:6379 as roadvant_prod";
    const redis = app.get<RedisService>(REDIS_CONNECTION);

    const failingPing = vi
      .spyOn(redis, "ping")
      .mockRejectedValueOnce(new Error(internals));

    const failingQuery = vi
      .spyOn(app.get<DatabaseService>(DATABASE_CONNECTION), "execute")
      .mockRejectedValueOnce(new Error(internals));

    try {
      const response = await request(app.getHttpServer())
        .get("/api/health/ready")
        .expect(503);

      // The global filter answers with the generic envelope; the indicators
      // log the reason instead of putting it in the check result.
      expect(response.body).toMatchObject({
        error: "Service Unavailable",
        statusCode: 503,
      });

      expect(JSON.stringify(response.body)).not.toContain("ECONNREFUSED");
    } finally {
      failingPing.mockRestore();
      failingQuery.mockRestore();
    }
  });

  it("reports geofence evaluation lag for monitoring, down once points wait too long", async () => {
    await resetE2eState(app);

    const healthy = await request(app.getHttpServer())
      .get("/api/health/geofencing")
      .expect(200);

    expect(healthy.body).toMatchObject({
      info: { geofenceEvaluation: { status: "up", lagSeconds: 0 } },
    });

    const session = await createTrackingAssignment();
    await insertTrackingSession(session);
    const receivedAt = new Date(Date.now() - 20 * 60_000);

    await db.insert(deliveryTrackingPoints).values({
      sessionId: session.id,
      sequence: 0,
      clientCapturedAt: receivedAt,
      capturedAt: receivedAt,
      receivedAt,
      latitude: 41.99,
      longitude: 21.42,
      accuracy: 10,
    });

    // Points waiting 20 minutes: the check fails.
    await request(app.getHttpServer())
      .get("/api/health/geofencing")
      .expect(503);

    await db
      .update(deliveryTrackingSessions)
      .set({ geofenceCursorSequence: 0 })
      .where(eq(deliveryTrackingSessions.id, session.id));

    await request(app.getHttpServer())
      .get("/api/health/geofencing")
      .expect(200);
  });
});
