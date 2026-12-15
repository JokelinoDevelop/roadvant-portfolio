import { asc, eq } from "drizzle-orm";
import request from "supertest";

import { deliveryStops } from "@/core/database/schemas";

import { db } from "../../../helpers/test-database";
import { createDeliveriesHarness } from "../../helpers/deliveries-harness";

describe("delivery lists (e2e)", () => {
  let harness: Awaited<ReturnType<typeof createDeliveriesHarness>>;

  beforeAll(async () => {
    harness = await createDeliveriesHarness();
  });

  beforeEach(async () => {
    await harness.reset();
  });

  afterAll(async () => {
    await harness.app.close();
  });

  it("paginates the driver inbox and delivery summaries beyond one page", async () => {
    const { app, brokerCookie, createDelivery, verifiedDriver, send } = harness;
    const email = "enabled-pagination@roadvant.test";
    const driverCookie = await verifiedDriver(email);

    // oxlint-disable no-await-in-loop -- In-process HTTP requests share state and must finish in order.
    for (let index = 0; index < 11; index += 1) {
      // Supertest must finish each in-process HTTP request before the next starts.
      const delivery = await createDelivery(`ENABLED-PAGE-${index}`);
      await send(delivery.id, email);
    }

    // oxlint-enable no-await-in-loop
    const inbox = await request(app.getHttpServer())
      .get("/api/v1/driver/requests?page=2&pageSize=5")
      .set("Cookie", driverCookie)
      .expect(200);

    expect(inbox.body.meta).toMatchObject({ total: 11, pageCount: 3 });
    expect(inbox.body.data).toHaveLength(5);

    expect(
      new Set(inbox.body.data.map((row: { id: string }) => row.id)).size
    ).toBe(5);

    const listed = await request(app.getHttpServer())
      .get("/api/v1/deliveries?search=ENABLED-PAGE&page=2&pageSize=5")
      .set("Cookie", brokerCookie)
      .expect(200);

    expect(listed.body.meta).toMatchObject({ total: 11, pageCount: 3 });
    expect(listed.body.data).toHaveLength(5);

    expect(
      listed.body.data.every(
        (row: { currentRequest: unknown; nextStop: unknown }) =>
          row.currentRequest && row.nextStop
      )
    ).toBe(true);
  });

  it("returns today's counts and accepts next-stop filters and sorting", async () => {
    const { app, brokerCookie, createDelivery } = harness;
    await createDelivery("TODAY-CONTRACT");

    const listed = await request(app.getHttpServer())
      .get("/api/v1/deliveries")
      .query({
        nextStopFrom: new Date(Date.now() - 60_000).toISOString(),
        nextStopType: "pickup",
        sortBy: "nextAppointment",
        view: "today",
      })
      .set("Cookie", brokerCookie)
      .expect(200);

    const attention = await request(app.getHttpServer())
      .get("/api/v1/deliveries")
      .query({ view: "attention" })
      .set("Cookie", brokerCookie)
      .expect(200);

    expect(attention.body.meta.attentionCount).toStrictEqual(
      expect.any(Number)
    );

    expect(
      attention.body.data.every((row: { attentionReasons: unknown[] }) =>
        Array.isArray(row.attentionReasons)
      )
    ).toBe(true);

    expect(listed.body.meta.today).toStrictEqual({
      drops: expect.any(Number),
      late: expect.any(Number),
      onSite: expect.any(Number),
      pickups: expect.any(Number),
    });

    await request(app.getHttpServer())
      .get("/api/v1/deliveries")
      .query({ nextStopFrom: "yesterday" })
      .set("Cookie", brokerCookie)
      .expect(400);

    // A day is a calendar date, not an instant or a word.
    await request(app.getHttpServer())
      .get("/api/v1/deliveries")
      .query({ nextStopDay: "tomorrow" })
      .set("Cookie", brokerCookie)
      .expect(400);
  });

  it("offers the same actions on a list row as on the delivery page", async () => {
    const { app, brokerCookie, createDelivery, send } = harness;
    const ready = await createDelivery("ACTIONS-READY");
    await send(ready.id, "actions-driver@roadvant.test");
    await createDelivery("ACTIONS-EMPTY", []);

    const listed = await request(app.getHttpServer())
      .get("/api/v1/deliveries?search=ACTIONS")
      .set("Cookie", brokerCookie)
      .expect(200);

    const details = await Promise.all(
      listed.body.data.map((row: { id: string }) =>
        request(app.getHttpServer())
          .get(`/api/v1/deliveries/${row.id}`)
          .set("Cookie", brokerCookie)
          .expect(200)
          .then((response) => response.body)
      )
    );

    for (const detail of details) {
      const row = listed.body.data.find(
        (candidate: { id: string }) => candidate.id === detail.id
      );

      expect(row.allowedActions).toStrictEqual(detail.allowedActions);
    }

    const empty = listed.body.data.find(
      (row: { loadNumber: string }) => row.loadNumber === "ACTIONS-EMPTY"
    );

    // A draft without stops cannot be sent to a driver yet.
    expect(empty.allowedActions).not.toContain("send_request");
  });

  it("serializes the lane, stop progress and driver for each row", async () => {
    const { app, brokerCookie, createDelivery, send } = harness;
    const { id } = await createDelivery("LANE-ROW");
    await send(id, "lane-driver@roadvant.test");

    const listed = await request(app.getHttpServer())
      .get("/api/v1/deliveries?search=LANE-ROW")
      .set("Cookie", brokerCookie)
      .expect(200);

    expect(listed.body.data).toStrictEqual([
      expect.objectContaining({
        currentRequest: expect.objectContaining({
          driverName: null,
          state: "pending",
        }),
        destination: { city: "Ohrid", region: null },
        nextStop: expect.objectContaining({
          arrivedAt: null,
          departedAt: null,
          position: 0,
        }),
        origin: { city: "Skopje", region: null },
        stopProgress: { completed: 0, total: 2 },
        tracking: null,
      }),
    ]);
  });

  it("returns appointment data for the first current stop and preserves null bounds", async () => {
    const { app, brokerCookie, createDelivery } = harness;

    const scheduled = await createDelivery("ENABLED-LIST-STOP-WINDOW", [
      { type: "pickup", locationName: "Departed", timeZone: "UTC" },
      { type: "dropoff", locationName: "Archived", timeZone: "UTC" },
      {
        type: "pickup",
        locationName: "Scheduled stop",
        timeZone: "Europe/Skopje",
      },
      { type: "dropoff", locationName: "Later stop", timeZone: "UTC" },
    ]);

    await createDelivery("ENABLED-LIST-STOP-UNSCHEDULED", [
      {
        type: "pickup",
        locationName: "Unscheduled stop",
        timeZone: "America/Los_Angeles",
      },
    ]);

    const scheduledStops = await db
      .select({ id: deliveryStops.id, position: deliveryStops.position })
      .from(deliveryStops)
      .where(eq(deliveryStops.deliveryId, scheduled.id))
      .orderBy(asc(deliveryStops.position));

    const departedAt = new Date("2026-09-20T09:00:00.000Z");
    const archivedAt = new Date("2026-09-20T10:00:00.000Z");
    const appointmentStart = new Date("2026-09-24T07:00:00.000Z");
    const appointmentEnd = new Date("2026-09-24T08:30:00.000Z");
    const departedStop = scheduledStops.find((stop) => stop.position === 0);
    const archivedStop = scheduledStops.find((stop) => stop.position === 1);
    const scheduledStop = scheduledStops.find((stop) => stop.position === 2);

    if (!(departedStop && archivedStop && scheduledStop)) {
      throw new Error("Expected all scheduled delivery stops to exist");
    }

    await db
      .update(deliveryStops)
      .set({ departedAt })
      .where(eq(deliveryStops.id, departedStop.id));

    await db
      .update(deliveryStops)
      .set({ archivedAt })
      .where(eq(deliveryStops.id, archivedStop.id));

    await db
      .update(deliveryStops)
      .set({ appointmentStart, appointmentEnd })
      .where(eq(deliveryStops.id, scheduledStop.id));

    const listed = await request(app.getHttpServer())
      .get("/api/v1/deliveries?search=ENABLED-LIST-STOP&pageSize=10")
      .set("Cookie", brokerCookie)
      .expect(200);

    const scheduledRow = listed.body.data.find(
      (row: { loadNumber: string }) =>
        row.loadNumber === "ENABLED-LIST-STOP-WINDOW"
    );

    const unscheduledRow = listed.body.data.find(
      (row: { loadNumber: string }) =>
        row.loadNumber === "ENABLED-LIST-STOP-UNSCHEDULED"
    );

    expect(scheduledRow.nextStop).toMatchObject({
      appointmentEnd: appointmentEnd.toISOString(),
      appointmentStart: appointmentStart.toISOString(),
      locationName: "Scheduled stop",
      position: 2,
      timeZone: "Europe/Skopje",
    });

    expect(unscheduledRow.nextStop).toMatchObject({
      appointmentEnd: null,
      appointmentStart: null,
      locationName: "Unscheduled stop",
      position: 0,
      timeZone: "America/Los_Angeles",
    });
  });
});
