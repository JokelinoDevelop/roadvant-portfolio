import type { INestApplication } from "@nestjs/common";
import request from "supertest";

import { createE2eApp } from "../../helpers/app-harness";

// Before any import reads `env.ts`: this file runs the app as an API process.
vi.hoisted(() => {
  process.env.PROCESS_ROLE = "api";
});

describe("PROCESS_ROLE=api (e2e)", () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createE2eApp();
  });

  afterAll(async () => {
    await app.close();
  });

  it("starts without any worker-only provider and serves requests", async () => {
    await request(app.getHttpServer()).get("/api/health/ready").expect(200);
  });

  it("registers no queue processor, reconciler or scan", async () => {
    const { PushProcessor } =
      await import("@/notifications/push/push.processor");

    const { AttentionNotifier } =
      await import("@/notifications/detection/attention-notifier");

    const { GeofenceEvaluationReconciler } =
      await import("@/deliveries/geofencing/geofence-evaluation.reconciler");

    expect(() => app.get(PushProcessor, { strict: false })).toThrow();
    expect(() => app.get(AttentionNotifier, { strict: false })).toThrow();

    expect(() =>
      app.get(GeofenceEvaluationReconciler, { strict: false })
    ).toThrow();
  });
});
