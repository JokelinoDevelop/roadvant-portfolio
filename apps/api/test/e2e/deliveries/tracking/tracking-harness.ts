import { randomUUID } from "node:crypto";

import type { INestApplication } from "@nestjs/common";
import { eq } from "drizzle-orm";
import request from "supertest";

import { users } from "@/core/database/schemas";

import { db } from "../../../helpers/test-database";
import { createTrackingAssignment } from "../../../integration/deliveries/tracking/tracking.fixtures";
import { createE2eApp } from "../../helpers/app-harness";
import { signUpAsRegularUser } from "../../helpers/auth-helper";
import { resetE2eState } from "../../helpers/reset-state";

const startBody = () => ({
  sessionId: randomUUID(),
  installationId: randomUUID(),
  clientStartedAt: "2026-10-29T12:00:00.000Z",
});

export async function createTrackingHarness(existingApp?: INestApplication) {
  const app = existingApp ?? (await createE2eApp());
  await resetE2eState(app);

  async function driver() {
    const email = `${randomUUID()}@tracking.test`;
    const cookie = await signUpAsRegularUser(app, email);
    const [user] = await db.select().from(users).where(eq(users.email, email));

    if (!user) {
      throw new Error("Missing driver fixture");
    }

    return { cookie, id: user.id };
  }

  const owner = await driver();
  const foreign = await driver();
  const assignment = await createTrackingAssignment(owner.id);

  const start = (
    body = startBody(),
    cookie = owner.cookie,
    requestId = assignment.requestId
  ) =>
    request(app.getHttpServer())
      .post(`/api/v1/driver/deliveries/${requestId}/tracking-sessions`)
      .set("Cookie", cookie)
      .send(body);

  const get = (path: string, cookie = owner.cookie) =>
    request(app.getHttpServer())
      .get(`/api/v1/driver/tracking/${path}`)
      .set("Cookie", cookie);

  // oxlint-disable-next-line anti-slop/no-unknown-parameters -- Send malformed HTTP fixtures without parsing away the invalid input.
  const post = (path: string, body: unknown, cookie = owner.cookie) =>
    request(app.getHttpServer())
      .post(`/api/v1/driver/tracking/sessions/${path}`)
      .set("Cookie", cookie)
      .set("Content-Type", "application/json")
      .send(JSON.stringify(body));

  return { app, owner, foreign, assignment, startBody, start, get, post };
}
