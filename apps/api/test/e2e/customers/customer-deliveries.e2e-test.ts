import { randomUUID } from "node:crypto";

import type { INestApplication } from "@nestjs/common";
import request from "supertest";

import { createAdminOrganization } from "../helpers/admin-organization";
import { createE2eApp } from "../helpers/app-harness";
import { createE2eCustomer } from "../helpers/customer";
import { resetE2eState } from "../helpers/reset-state";

describe("delivery customer assignments", () => {
  let app: INestApplication;
  let cookie: string;

  beforeAll(async () => {
    app = await createE2eApp();
  });

  beforeEach(async () => {
    await resetE2eState(app);
    const org = await createAdminOrganization(app, "assignments");
    cookie = org.ownerCookie;
  });

  afterAll(async () => {
    await app.close();
  });

  it.each([undefined, null, "invalid"])(
    "rejects missing or invalid customerId %s",
    async (customerId) => {
      await request(app.getHttpServer())
        .post("/api/v1/deliveries")
        .set("Cookie", cookie)
        .send({ loadNumber: "LOAD", customerId })
        .expect(400);
    }
  );

  it("rejects missing or foreign customers without disclosing them", async () => {
    const customer = await createE2eCustomer(app, cookie);

    const other = await createAdminOrganization(app, "other");

    await request(app.getHttpServer())
      .post("/api/auth/organization/set-active")
      .set("Cookie", cookie)
      .send({ organizationId: other.organizationId })
      .expect(200);

    await Promise.all(
      [customer.id, randomUUID()].map((customerId) =>
        request(app.getHttpServer())
          .post("/api/v1/deliveries")
          .set("Cookie", cookie)
          .send({ loadNumber: "LOAD", customerId })
          .expect(404)
      )
    );
  });

  it("retains archived relationships, validates replacements, displays current names, and restores assignments after unarchive", async () => {
    const customer = await createE2eCustomer(app, cookie);

    const created = await request(app.getHttpServer())
      .post("/api/v1/deliveries")
      .set("Cookie", cookie)
      .send({ loadNumber: "LOAD", customerId: customer.id })
      .expect(201);

    expect(created.body.customer).toMatchObject({
      id: customer.id,

      name: customer.name,
    });

    expect(created.body.customer).not.toHaveProperty("email");

    await request(app.getHttpServer())
      .patch(`/api/v1/customers/${customer.id}`)
      .set("Cookie", cookie)
      .send({ name: "Renamed" })
      .expect(200);

    const archived = await request(app.getHttpServer())
      .post(`/api/v1/customers/${customer.id}/archive`)
      .set("Cookie", cookie)
      .expect(200);

    await request(app.getHttpServer())
      .post("/api/v1/deliveries")
      .set("Cookie", cookie)
      .send({ loadNumber: "NEW", customerId: customer.id })
      .expect(409);

    const edited = await request(app.getHttpServer())
      .patch(`/api/v1/deliveries/${created.body.id}`)
      .set("Cookie", cookie)
      .send({ notes: "Notes only" })
      .expect(200);

    expect(edited.body.customer).toMatchObject({
      name: "Renamed",
      archivedAt: archived.body.archivedAt,
    });

    await request(app.getHttpServer())
      .patch(`/api/v1/deliveries/${created.body.id}`)
      .set("Cookie", cookie)
      .send({ customerId: customer.id })
      .expect(200);

    const replacement = await createE2eCustomer(app, cookie, "Replacement");

    await request(app.getHttpServer())
      .post(`/api/v1/customers/${replacement.id}/archive`)
      .set("Cookie", cookie)
      .expect(200);

    await request(app.getHttpServer())
      .patch(`/api/v1/deliveries/${created.body.id}`)
      .set("Cookie", cookie)
      .send({ customerId: replacement.id })
      .expect(409);

    const active = await createE2eCustomer(app, cookie, "Active");

    await request(app.getHttpServer())
      .patch(`/api/v1/deliveries/${created.body.id}`)
      .set("Cookie", cookie)
      .send({ customerId: active.id })
      .expect(200);

    await request(app.getHttpServer())
      .post(`/api/v1/deliveries/${created.body.id}/cancel`)
      .set("Cookie", cookie)
      .expect(200);

    await request(app.getHttpServer())
      .patch(`/api/v1/deliveries/${created.body.id}`)
      .set("Cookie", cookie)
      .send({ customerId: customer.id })
      .expect(409);

    const restored = await request(app.getHttpServer())
      .post(`/api/v1/customers/${customer.id}/unarchive`)
      .set("Cookie", cookie)
      .expect(200);

    expect(restored.body.archivedAt).toBeNull();

    const reassigned = await request(app.getHttpServer())
      .post("/api/v1/deliveries")
      .set("Cookie", cookie)
      .send({ loadNumber: "RESTORED", customerId: customer.id })
      .expect(201);

    expect(reassigned.body.customer).toMatchObject({
      id: customer.id,
      name: "Renamed",
    });
  });
});
