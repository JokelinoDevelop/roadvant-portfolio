import type { INestApplication } from "@nestjs/common";
import { eq } from "drizzle-orm";
import request from "supertest";

import { deliveries, driverRequests } from "@/core/database/schemas";

import { db } from "../../../helpers/test-database";
import { createAdminOrganization } from "../../helpers/admin-organization";
import { createE2eApp } from "../../helpers/app-harness";
import { signUpAsRegularUser } from "../../helpers/auth-helper";
import { createE2eCustomer } from "../../helpers/customer";
import { resetE2eState } from "../../helpers/reset-state";

describe("individual stop operations (e2e)", () => {
  let app: INestApplication;
  let customerId: string;
  let cookie: string;
  let adminId: string;

  beforeAll(async () => {
    app = await createE2eApp();
  });

  beforeEach(async () => {
    await resetE2eState(app);
    const organization = await createAdminOrganization(app, "stop-operations");
    ({ ownerCookie: cookie, adminId } = organization);
    const customer = await createE2eCustomer(app, cookie);
    customerId = customer.id;
  });

  afterAll(async () => {
    await app.close();
  });

  function createDelivery(count = 2) {
    return request(app.getHttpServer())
      .post("/api/v1/deliveries")
      .set("Cookie", cookie)
      .send({
        customerId,
        loadNumber: crypto.randomUUID(),
        stops: Array.from({ length: count }, (_, i) => ({
          type: i === 0 ? "pickup" : "dropoff",
          locationName: `Location ${i}`,
          street: "123 Main Street",
          city: "Chicago",
          country: "US",
          timeZone: "America/Chicago",
          instructions: "Keep these instructions",
          appointmentStart: "2026-09-28T14:00:00.123Z",
          appointmentEnd: "2026-09-28T15:00:00.123Z",
        })),
      })
      .expect(201);
  }

  it("appends a stop and patches only supplied fields, including explicit nulls", async () => {
    const { body: initial } = await createDelivery();
    const url = `/api/v1/deliveries/${initial.id}/stops`;

    const added = await request(app.getHttpServer())
      .post(url)
      .set("Cookie", cookie)
      .send({ type: "dropoff", locationName: "New destination" })
      .expect(201);

    expect(added.body.stops).toHaveLength(3);

    expect(added.body.stops[2]).toMatchObject({
      position: 2,
      locationName: "New destination",
      timeZone: "UTC",
    });

    const changed = await request(app.getHttpServer())
      .patch(`${url}/${initial.stops[0].id}`)
      .set("Cookie", cookie)
      .send({ locationName: "Renamed origin", instructions: null })
      .expect(200);

    expect(changed.body.stops[0]).toMatchObject({
      locationName: "Renamed origin",
      instructions: null,
      street: "123 Main Street",
      appointmentStart: "2026-09-28T14:00:00.123Z",
      appointmentEnd: "2026-09-28T15:00:00.123Z",
    });

    expect(changed.body.stops[2].id).toBe(added.body.stops[2].id);
    expect(changed.body.nextStop.id).toBe(initial.stops[0].id);
  });

  it("preserves simultaneous additions and edits to separate fields", async () => {
    const { body: initial } = await createDelivery();
    const url = `/api/v1/deliveries/${initial.id}/stops`;

    await Promise.all([
      request(app.getHttpServer())
        .post(url)
        .set("Cookie", cookie)
        .send({ type: "pickup", locationName: "Extra pickup" })
        .expect(201),
      request(app.getHttpServer())
        .post(url)
        .set("Cookie", cookie)
        .send({ type: "dropoff", locationName: "Extra dropoff" })
        .expect(201),
      request(app.getHttpServer())
        .patch(`${url}/${initial.stops[0].id}`)
        .set("Cookie", cookie)
        .send({ city: "New city" })
        .expect(200),
      request(app.getHttpServer())
        .patch(`${url}/${initial.stops[0].id}`)
        .set("Cookie", cookie)
        .send({ instructions: "New instructions" })
        .expect(200),
    ]);

    const latest = await request(app.getHttpServer())
      .get(`/api/v1/deliveries/${initial.id}`)
      .set("Cookie", cookie)
      .expect(200);

    expect(
      latest.body.stops.map((stop: { position: number }) => stop.position)
    ).toEqual([0, 1, 2, 3]);

    expect(latest.body.stops[0]).toMatchObject({
      city: "New city",
      instructions: "New instructions",
    });

    expect(
      latest.body.stops.map(
        (stop: { locationName: string }) => stop.locationName
      )
    ).toEqual(expect.arrayContaining(["Extra pickup", "Extra dropoff"]));
  });

  it("moves against the current order, keeps boundary moves unchanged, and closes removal gaps", async () => {
    const { body: initial } = await createDelivery(3);
    const url = `/api/v1/deliveries/${initial.id}/stops`;
    const [a, b, c] = initial.stops;

    const moved = await request(app.getHttpServer())
      .post(`${url}/${b.id}/move`)
      .set("Cookie", cookie)
      .send({ direction: "up" })
      .expect(200);

    expect(moved.body.stops.map((stop: { id: string }) => stop.id)).toEqual([
      b.id,
      a.id,
      c.id,
    ]);

    const boundary = await request(app.getHttpServer())
      .post(`${url}/${b.id}/move`)
      .set("Cookie", cookie)
      .send({ direction: "up" })
      .expect(200);

    expect(boundary.body.updatedAt).toBe(moved.body.updatedAt);

    await request(app.getHttpServer())
      .post(`${url}/${b.id}/move`)
      .set("Cookie", cookie)
      .send({ direction: "down" })
      .expect(200);

    const removed = await request(app.getHttpServer())
      .delete(`${url}/${b.id}`)
      .set("Cookie", cookie)
      .expect(200);

    expect(
      removed.body.stops.map((stop: { id: string; position: number }) => ({
        id: stop.id,
        position: stop.position,
      }))
    ).toEqual([
      { id: a.id, position: 0 },
      { id: c.id, position: 1 },
    ]);

    await request(app.getHttpServer())
      .patch(`${url}/${b.id}`)
      .set("Cookie", cookie)
      .send({ city: "Gone" })
      .expect(404);
  });

  it("validates appointments against retained values and rejects invalid inputs", async () => {
    const { body: initial } = await createDelivery();
    const url = `/api/v1/deliveries/${initial.id}/stops`;

    await request(app.getHttpServer())
      .patch(`${url}/${initial.stops[0].id}`)
      .set("Cookie", cookie)
      .send({ appointmentEnd: "2026-09-28T13:00:00Z" })
      .expect(400);

    await request(app.getHttpServer())
      .post(url)
      .set("Cookie", cookie)
      .send({ type: "pickup", timeZone: "Invalid/Zone" })
      .expect(400);

    await request(app.getHttpServer())
      .patch(`${url}/${initial.stops[0].id}`)
      .set("Cookie", cookie)
      .send({ position: 5 })
      .expect(400);

    await request(app.getHttpServer())
      .patch(`${url}/${initial.stops[0].id}`)
      .set("Cookie", cookie)
      .send({})
      .expect(400);

    await request(app.getHttpServer())
      .post(`${url}/${initial.stops[0].id}/move`)
      .set("Cookie", cookie)
      .send({ direction: "left" })
      .expect(400);
  });

  it("enforces the stop limit even when additions race", async () => {
    const { body: initial } = await createDelivery(99);
    const url = `/api/v1/deliveries/${initial.id}/stops`;

    const results = await Promise.all(
      [1, 2].map(() =>
        request(app.getHttpServer())
          .post(url)
          .set("Cookie", cookie)
          .send({ type: "pickup" })
      )
    );

    expect(results.map((result) => result.status).toSorted()).toEqual([
      201, 409,
    ]);

    const latest = await request(app.getHttpServer())
      .get(`/api/v1/deliveries/${initial.id}`)
      .set("Cookie", cookie)
      .expect(200);

    expect(latest.body.stops).toHaveLength(100);
  });

  it("protects foreign stops and rejects changes without permission or on terminal deliveries", async () => {
    const { body: initial } = await createDelivery();
    const { body: foreign } = await createDelivery();
    const url = `/api/v1/deliveries/${initial.id}/stops`;
    const foreignStop = foreign.stops[0].id;

    await request(app.getHttpServer())
      .patch(`${url}/${foreignStop}`)
      .set("Cookie", cookie)
      .send({ city: "Wrong" })
      .expect(404);

    await request(app.getHttpServer())
      .delete(`${url}/${foreignStop}`)
      .set("Cookie", cookie)
      .expect(404);

    await request(app.getHttpServer())
      .post(`${url}/${foreignStop}/move`)
      .set("Cookie", cookie)
      .send({ direction: "up" })
      .expect(404);

    const outsider = await signUpAsRegularUser(app, "outsider@roadvant.test");

    await request(app.getHttpServer())
      .post(url)
      .send({ type: "pickup" })
      .expect(401);

    await request(app.getHttpServer())
      .post(url)
      .set("Cookie", outsider)
      .send({ type: "pickup" })
      .expect(403);

    await db
      .update(deliveries)
      .set({ status: "completed" })
      .where(eq(deliveries.id, initial.id));

    await request(app.getHttpServer())
      .post(url)
      .set("Cookie", cookie)
      .send({ type: "pickup" })
      .expect(409);

    await request(app.getHttpServer())
      .patch(`${url}/${initial.stops[0].id}`)
      .set("Cookie", cookie)
      .send({ city: "Wrong" })
      .expect(409);

    await request(app.getHttpServer())
      .delete(`${url}/${initial.stops[0].id}`)
      .set("Cookie", cookie)
      .expect(409);

    await request(app.getHttpServer())
      .post(`${url}/${initial.stops[0].id}/move`)
      .set("Cookie", cookie)
      .send({ direction: "up" })
      .expect(409);
  });

  it("retains milestone restrictions and archives removed stops with cleared history", async () => {
    const { body: initial } = await createDelivery();
    const url = `/api/v1/deliveries/${initial.id}/stops/${initial.stops[0].id}`;

    await db
      .update(deliveries)
      .set({ status: "awaiting_driver" })
      .where(eq(deliveries.id, initial.id));

    await request(app.getHttpServer())
      .put(`${url}/milestones/arrival`)
      .set("Cookie", cookie)
      .send({ value: "2026-09-28T14:00:00Z" })
      .expect(200);

    await request(app.getHttpServer())
      .delete(url)
      .set("Cookie", cookie)
      .expect(409);

    await request(app.getHttpServer())
      .put(`${url}/milestones/arrival`)
      .set("Cookie", cookie)
      .send({ value: null })
      .expect(200);

    const removed = await request(app.getHttpServer())
      .delete(url)
      .set("Cookie", cookie)
      .expect(200);

    expect(removed.body.stops).toHaveLength(1);

    await request(app.getHttpServer())
      .patch(url)
      .set("Cookie", cookie)
      .send({ city: "Archived" })
      .expect(404);
  });

  it("requires complete addresses while a driver request is active", async () => {
    const { body: initial } = await createDelivery();

    await db.insert(driverRequests).values({
      deliveryId: initial.id,
      email: "driver@example.test",
      state: "pending",
      senderId: adminId,
    });

    const url = `/api/v1/deliveries/${initial.id}/stops`;

    await request(app.getHttpServer())
      .post(url)
      .set("Cookie", cookie)
      .send({ type: "pickup" })
      .expect(409);

    await request(app.getHttpServer())
      .patch(`${url}/${initial.stops[0].id}`)
      .set("Cookie", cookie)
      .send({ street: null })
      .expect(409);

    const changed = await request(app.getHttpServer())
      .patch(`${url}/${initial.stops[0].id}`)
      .set("Cookie", cookie)
      .send({ instructions: "Updated instructions" })
      .expect(200);

    expect(changed.body.stops[0].instructions).toBe("Updated instructions");
  });
});
