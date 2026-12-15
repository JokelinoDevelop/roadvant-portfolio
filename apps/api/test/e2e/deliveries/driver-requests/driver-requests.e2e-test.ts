import type { INestApplication } from "@nestjs/common";
import { eq } from "drizzle-orm";
import request from "supertest";

import {
  deliveries,
  deliveryStops,
  driverRequests,
  users,
} from "@/core/database/schemas";

import { db } from "../../../helpers/test-database";
import { TEST_ADMIN_EMAIL } from "../../../helpers/test-environment";
import { createE2eApp } from "../../helpers/app-harness";
import {
  signInAsInitialAdmin,
  signInAsRegularUser,
  signUpAsRegularUser,
} from "../../helpers/auth-helper";
import { createE2eCustomer } from "../../helpers/customer";
import { resetE2eState } from "../../helpers/reset-state";

describe("driver requests (e2e)", () => {
  let app: INestApplication;
  let customerId: string;
  let brokerCookie: string;
  let brokerId: string;

  beforeAll(async () => {
    app = await createE2eApp();
    await resetE2eState(app);

    const [admin] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, TEST_ADMIN_EMAIL));

    if (!admin) {
      throw new Error("E2E admin missing");
    }

    brokerId = admin.id;
    const adminCookie = await signInAsInitialAdmin(app);

    await request(app.getHttpServer())
      .post("/api/v1/organizations")
      .set("Cookie", adminCookie)
      .send({
        name: "Driver Requests Test",
        slug: `driver-requests-${Date.now()}`,
        userId: admin.id,
      })
      .expect(201);

    brokerCookie = await signInAsInitialAdmin(app);
    const customer = await createE2eCustomer(app, brokerCookie);
    customerId = customer.id;
  });

  afterAll(async () => {
    await app.close();
  });

  it("shows a verified email match and attaches the accepting driver", async () => {
    const delivery = await request(app.getHttpServer())
      .post("/api/v1/deliveries")
      .set("Cookie", brokerCookie)
      .send({
        customerId,
        loadNumber: `LOAD-DRIVER-${Date.now()}`,
        stops: [
          {
            type: "pickup",
            locationName: "Origin",
            street: "1 Main",
            city: "Skopje",
            country: "MK",
            timeZone: "Europe/Skopje",
            appointmentStart: "2026-10-19T06:00:00.000Z",
            appointmentEnd: "2026-10-19T08:00:00.000Z",
          },
          {
            type: "pickup",
            city: "Veles",
            timeZone: "Europe/Skopje",
          },
          {
            type: "dropoff",
            city: "Bitola",
            timeZone: "Europe/Skopje",
          },
          {
            type: "dropoff",
            locationName: "Destination",
            street: "2 Main",
            city: "Ohrid",
            country: "MK",
            timeZone: "Europe/Skopje",
          },
        ],
      })
      .expect(201);

    await db
      .update(deliveries)
      .set({ status: "awaiting_driver" })
      .where(eq(deliveries.id, delivery.body.id));

    const driverEmail = `driver-${Date.now()}@roadvant.test`;

    const [storedRequest] = await db
      .insert(driverRequests)
      .values({
        deliveryId: delivery.body.id,
        email: driverEmail.toUpperCase(),
        senderId: brokerId,
        state: "pending",
      })
      .returning();

    if (!storedRequest) {
      throw new Error("Driver request fixture was not inserted");
    }

    const unverifiedCookie = await signUpAsRegularUser(app, driverEmail);

    await request(app.getHttpServer())
      .get("/api/v1/driver/requests")
      .set("Cookie", unverifiedCookie)
      .expect(200)
      .expect((response) => expect(response.body.data).toHaveLength(0));

    await request(app.getHttpServer())
      .get(`/api/v1/driver/requests/${storedRequest.id}`)
      .set("Cookie", unverifiedCookie)
      .expect(404);

    await request(app.getHttpServer())
      .post(`/api/v1/driver/requests/${storedRequest.id}/accept`)
      .set("Cookie", unverifiedCookie)
      .expect(404);

    await db
      .update(users)
      .set({ emailVerified: true })
      .where(eq(users.email, driverEmail));

    const driverCookie = await signInAsRegularUser(app, driverEmail);

    const inbox = await request(app.getHttpServer())
      .get("/api/v1/driver/requests")
      .set("Cookie", driverCookie)
      .expect(200);

    expect(inbox.body.data).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: storedRequest.id,
          loadNumber: delivery.body.loadNumber,
          pickup: expect.objectContaining({
            city: "Skopje",
            timeZone: "Europe/Skopje",
            appointmentStart: "2026-10-19T06:00:00.000Z",
            appointmentEnd: "2026-10-19T08:00:00.000Z",
          }),
          dropoff: expect.objectContaining({ city: "Ohrid" }),
          brokerName: "Driver Requests Test",
          stopProgress: {
            total: 4,
            departed: 0,
            next: expect.objectContaining({
              number: 1,
              type: "pickup",
              city: "Skopje",
              arrivedAt: null,
            }),
          },
          tracking: null,
        }),
      ])
    );

    expect(inbox.body.data[0]).not.toHaveProperty("version");

    await request(app.getHttpServer())
      .get("/api/v1/driver/requests?view=invalid")
      .set("Cookie", driverCookie)
      .expect(400);

    const requestsView = await request(app.getHttpServer())
      .get("/api/v1/driver/requests?view=requests&pageSize=1")
      .set("Cookie", driverCookie)
      .expect(200);

    expect(requestsView.body.meta.total).toBe(1);

    await request(app.getHttpServer())
      .get("/api/v1/driver/deliveries?view=requests")
      .set("Cookie", driverCookie)
      .expect(400);

    await request(app.getHttpServer())
      .get(`/api/v1/driver/deliveries/${storedRequest.id}`)
      .set("Cookie", driverCookie)
      .expect(404);

    const detail = await request(app.getHttpServer())
      .get(`/api/v1/driver/requests/${storedRequest.id}`)
      .set("Cookie", driverCookie)
      .expect(200);

    expect(detail.body.stops).toHaveLength(4);
    expect(detail.body.brokerName).toBe("Driver Requests Test");
    expect(detail.body.delivery).not.toHaveProperty("version");

    const accepted = await request(app.getHttpServer())
      .post(`/api/v1/driver/requests/${storedRequest.id}/accept`)
      .set("Cookie", driverCookie)
      .expect(200);

    expect(accepted.body.state).toBe("accepted");
    expect(accepted.body).not.toHaveProperty("version");

    const [updatedRequest] = await db
      .select()
      .from(driverRequests)
      .where(eq(driverRequests.id, storedRequest.id));

    const [driver] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, driverEmail));

    expect(updatedRequest).toMatchObject({
      matchedUserId: driver?.id,
      state: "accepted",
    });

    const pendingAfterAccept = await request(app.getHttpServer())
      .get("/api/v1/driver/requests?view=requests")
      .set("Cookie", driverCookie)
      .expect(200);

    expect(pendingAfterAccept.body.meta.total).toBe(0);

    const active = await request(app.getHttpServer())
      .get("/api/v1/driver/deliveries")
      .set("Cookie", driverCookie)
      .expect(200);

    expect(active.body.data).toEqual([
      expect.objectContaining({
        id: storedRequest.id,
        deliveryStatus: "active",
      }),
    ]);

    await request(app.getHttpServer())
      .get(`/api/v1/driver/deliveries/${storedRequest.id}`)
      .set("Cookie", driverCookie)
      .expect(200);

    await request(app.getHttpServer())
      .post(`/api/v1/driver/requests/${storedRequest.id}/accept`)
      .set("Cookie", driverCookie)
      .expect(409);

    const changedEmail = `changed-${driverEmail}`;

    await db
      .update(users)
      .set({ email: changedEmail, emailVerified: false })
      .where(eq(users.email, driverEmail));

    const changedEmailCookie = await signInAsRegularUser(app, changedEmail);

    await request(app.getHttpServer())
      .get(`/api/v1/driver/requests/${storedRequest.id}`)
      .set("Cookie", changedEmailCookie)
      .expect(200);

    await db
      .update(deliveries)
      .set({ status: "completed", completedAt: new Date() })
      .where(eq(deliveries.id, delivery.body.id));

    const history = await request(app.getHttpServer())
      .get("/api/v1/driver/deliveries?view=history")
      .set("Cookie", changedEmailCookie)
      .expect(200);

    expect(history.body.data).toEqual([
      expect.objectContaining({
        id: storedRequest.id,
        deliveryStatus: "completed",
      }),
    ]);

    await db
      .update(deliveryStops)
      .set({ archivedAt: new Date() })
      .where(eq(deliveryStops.deliveryId, delivery.body.id));

    const withoutStops = await request(app.getHttpServer())
      .get("/api/v1/driver/deliveries?view=history")
      .set("Cookie", changedEmailCookie)
      .expect(200);

    expect(withoutStops.body.data).toEqual([
      expect.objectContaining({
        id: storedRequest.id,
        pickup: null,
        dropoff: null,
      }),
    ]);

    const foreignCookie = await signUpAsRegularUser(
      app,
      `foreign-${driverEmail}`
    );

    await request(app.getHttpServer())
      .get(`/api/v1/driver/requests/${storedRequest.id}`)
      .set("Cookie", foreignCookie)
      .expect(404);

    await db
      .update(deliveries)
      .set({ status: "cancelled" })
      .where(eq(deliveries.id, delivery.body.id));

    await Promise.all(
      ["requests", "deliveries"].map((resource) =>
        request(app.getHttpServer())
          .get(`/api/v1/driver/${resource}/${storedRequest.id}`)
          .set("Cookie", changedEmailCookie)
          .expect(404)
      )
    );

    const afterCancellation = await request(app.getHttpServer())
      .get("/api/v1/driver/requests")
      .set("Cookie", changedEmailCookie)
      .expect(200);

    expect(afterCancellation.body.meta.total).toBe(0);
  });

  it("exposes only resolved stop coordinates to the driver", async () => {
    const delivery = await request(app.getHttpServer())
      .post("/api/v1/deliveries")
      .set("Cookie", brokerCookie)
      .send({
        customerId,
        loadNumber: `LOAD-COORDS-${Date.now()}`,
        stops: [
          {
            type: "pickup",
            locationName: "Origin",
            street: "1 Main",
            city: "Skopje",
            country: "MK",
            timeZone: "Europe/Skopje",
          },
          {
            type: "dropoff",
            locationName: "Destination",
            street: "2 Main",
            city: "Ohrid",
            country: "MK",
            timeZone: "Europe/Skopje",
          },
        ],
      })
      .expect(201);

    const [pickup] = delivery.body.stops;

    await db
      .update(deliveryStops)
      .set({ latitude: 41.9981, longitude: 21.4254, geocodeStatus: "resolved" })
      .where(eq(deliveryStops.id, pickup.id));

    // A distance stored for some other route must not be shown for these stops.
    await db
      .update(deliveries)
      .set({
        status: "awaiting_driver",
        drivingDistanceMeters: 171_000,
        drivingDistanceRouteKey: "21.42540,41.99810;20.80160,41.11720",
      })
      .where(eq(deliveries.id, delivery.body.id));

    const driverEmail = `coords-${Date.now()}@roadvant.test`;

    const [storedRequest] = await db
      .insert(driverRequests)
      .values({
        deliveryId: delivery.body.id,
        email: driverEmail,
        senderId: brokerId,
        state: "pending",
      })
      .returning();

    if (!storedRequest) {
      throw new Error("Driver request fixture was not inserted");
    }

    await signUpAsRegularUser(app, driverEmail);

    await db
      .update(users)
      .set({ emailVerified: true })
      .where(eq(users.email, driverEmail));

    const driverCookie = await signInAsRegularUser(app, driverEmail);

    const detail = await request(app.getHttpServer())
      .get(`/api/v1/driver/requests/${storedRequest.id}`)
      .set("Cookie", driverCookie)
      .expect(200);

    expect(
      detail.body.stops.map(
        (stop: { coordinates: unknown }) => stop.coordinates
      )
    ).toEqual([{ latitude: 41.9981, longitude: 21.4254 }, null]);

    expect(detail.body.stops[0]).not.toHaveProperty("latitude");
    expect(detail.body.drivingDistanceMeters).toBeNull();

    // "Near me" needs the driver's position, and only that view accepts one.
    await request(app.getHttpServer())
      .get("/api/v1/driver/requests?view=near_me")
      .set("Cookie", driverCookie)
      .expect(400);

    await request(app.getHttpServer())
      .get(
        "/api/v1/driver/requests?view=requests&latitude=41.99&longitude=21.42"
      )
      .set("Cookie", driverCookie)
      .expect(400);

    const near = await request(app.getHttpServer())
      .get("/api/v1/driver/requests?view=near_me&latitude=42.0&longitude=21.43")
      .set("Cookie", driverCookie)
      .expect(200);

    expect(
      near.body.data.map(
        (item: { id: string; pickupDistanceMeters: number }) => [
          item.id,
          item.pickupDistanceMeters,
        ]
      )
    ).toEqual([[storedRequest.id, 435]]);

    const farAway = await request(app.getHttpServer())
      .get("/api/v1/driver/requests?view=near_me&latitude=48.85&longitude=2.35")
      .set("Cookie", driverCookie)
      .expect(200);

    expect(farAway.body.data).toEqual([]);
  });

  it("requires a session for driver reads and decisions", async () => {
    await request(app.getHttpServer())
      .get("/api/v1/driver/requests")
      .expect(401);

    await request(app.getHttpServer())
      .get("/api/v1/driver/deliveries")
      .expect(401);
  });
});
