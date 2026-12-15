import type { INestApplication } from "@nestjs/common";
import request from "supertest";

import { createE2eApp } from "../../helpers/app-harness";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;

describe("request ids (e2e)", () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createE2eApp();
  });

  afterAll(async () => {
    await app.close();
  });

  it("gives every response a request id", async () => {
    const response = await request(app.getHttpServer())
      .get("/api/health")
      .expect(200);

    expect(response.headers["x-request-id"]).toMatch(UUID);
  });

  it("keeps a well-formed incoming id, so logs line up across services", async () => {
    const response = await request(app.getHttpServer())
      .get("/api/health")
      .set("X-Request-Id", "lb-4f1c9a2e_trace")
      .expect(200);

    expect(response.headers["x-request-id"]).toBe("lb-4f1c9a2e_trace");
  });

  it("replaces an incoming id that could inject text into the logs", async () => {
    const response = await request(app.getHttpServer())
      .get("/api/health")
      .set("X-Request-Id", 'abc def" injected=1')
      .expect(200);

    expect(response.headers["x-request-id"]).toMatch(UUID);
  });
});
