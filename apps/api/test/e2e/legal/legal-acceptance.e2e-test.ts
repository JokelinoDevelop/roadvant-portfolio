import type { INestApplication } from "@nestjs/common";
import { LEGAL_DOCUMENT_VERSIONS } from "@roadvant/shared/legal-documents";
import request from "supertest";

import { createE2eApp } from "../helpers/app-harness";
import { signUpAsRegularUser } from "../helpers/auth-helper";
import { resetE2eState } from "../helpers/reset-state";

const CURRENT = {
  termsVersion: LEGAL_DOCUMENT_VERSIONS.terms,
  privacyVersion: LEGAL_DOCUMENT_VERSIONS.privacy,
};

describe("legal acceptance routes (e2e)", () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createE2eApp();
  });

  beforeEach(async () => {
    await resetE2eState(app);
  });

  afterAll(async () => {
    await app.close();
  });

  it("requires a session", async () => {
    await request(app.getHttpServer())
      .get("/api/v1/legal/acceptance")
      .expect(401);

    await request(app.getHttpServer())
      .post("/api/v1/legal/acceptance")
      .send(CURRENT)
      .expect(401);
  });

  it("records acceptance of the current versions for that user only", async () => {
    const accepting = await signUpAsRegularUser(app, "accepting@roadvant.test");
    const other = await signUpAsRegularUser(app, "other@roadvant.test");

    await request(app.getHttpServer())
      .get("/api/v1/legal/acceptance")
      .set("Cookie", accepting)
      .expect(200, { hasAcceptedCurrent: false, current: CURRENT });

    await request(app.getHttpServer())
      .post("/api/v1/legal/acceptance")
      .set("Cookie", accepting)
      .send(CURRENT)
      .expect(201, { hasAcceptedCurrent: true, current: CURRENT });

    await request(app.getHttpServer())
      .get("/api/v1/legal/acceptance")
      .set("Cookie", accepting)
      .expect(200, { hasAcceptedCurrent: true, current: CURRENT });

    await request(app.getHttpServer())
      .get("/api/v1/legal/acceptance")
      .set("Cookie", other)
      .expect(200, { hasAcceptedCurrent: false, current: CURRENT });
  });

  it("rejects versions that are not current", async () => {
    const cookie = await signUpAsRegularUser(app, "stale@roadvant.test");

    await request(app.getHttpServer())
      .post("/api/v1/legal/acceptance")
      .set("Cookie", cookie)
      .send({ ...CURRENT, termsVersion: "2020-01-01" })
      .expect(409);

    await request(app.getHttpServer())
      .get("/api/v1/legal/acceptance")
      .set("Cookie", cookie)
      .expect(200, { hasAcceptedCurrent: false, current: CURRENT });
  });
});
