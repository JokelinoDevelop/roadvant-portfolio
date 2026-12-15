import { randomUUID } from "node:crypto";

import type { INestApplication } from "@nestjs/common";
import { eq } from "drizzle-orm";
import request from "supertest";

import { customers } from "@/core/database/schemas";

import { db } from "../../helpers/test-database";
import { createAdminOrganization } from "../helpers/admin-organization";
import { createE2eApp } from "../helpers/app-harness";
import { resetE2eState } from "../helpers/reset-state";

// The production bug this catches: a client that retries a create after a
// timeout gets a second record instead of the first one back.
describe("idempotent create routes (e2e)", () => {
  let app: INestApplication;
  let cookie: string;
  let organizationId: string;

  beforeAll(async () => {
    app = await createE2eApp();
  });

  beforeEach(async () => {
    await resetE2eState(app);

    ({ ownerCookie: cookie, organizationId } = await createAdminOrganization(
      app,
      "idempotency"
    ));
  });

  afterAll(async () => {
    await app.close();
  });

  const create = (body: { name: string }, key?: string) => {
    const call = request(app.getHttpServer())
      .post("/api/v1/customers")
      .set("Cookie", cookie);

    return (key ? call.set("Idempotency-Key", key) : call).send(body);
  };

  const customerCount = async () => {
    const rows = await db
      .select({ id: customers.id })
      .from(customers)
      .where(eq(customers.organizationId, organizationId));

    return rows.length;
  };

  it("replays the first response to a retry with the same key", async () => {
    const key = randomUUID();
    const first = await create({ name: "Acme" }, key).expect(201);
    const retry = await create({ name: "Acme" }, key).expect(201);

    expect(retry.headers["idempotent-replayed"]).toBe("true");
    expect(retry.body).toEqual(first.body);
    expect(await customerCount()).toBe(1);
  });

  it("refuses a key reused for a different request", async () => {
    const key = randomUUID();
    await create({ name: "Acme" }, key).expect(201);

    await create({ name: "Globex" }, key).expect(422);

    expect(await customerCount()).toBe(1);
  });

  it("runs a refused create again instead of replaying the refusal", async () => {
    const key = randomUUID();
    await create({ name: "" }, key).expect(400);

    const retry = await create({ name: "" }, key).expect(400);

    expect(retry.headers["idempotent-replayed"]).toBeUndefined();
    expect(await customerCount()).toBe(0);
  });

  it("creates every time when no key is sent", async () => {
    await create({ name: "Acme" }).expect(201);
    await create({ name: "Acme" }).expect(201);

    expect(await customerCount()).toBe(2);
  });
});
