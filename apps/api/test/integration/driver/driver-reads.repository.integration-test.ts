import { randomUUID } from "node:crypto";

import type { TestingModule } from "@nestjs/testing";
import { eq, sql } from "drizzle-orm";

import {
  deliveries,
  deliveryStops,
  driverRequests,
  users,
} from "@/core/database/schemas";
import { DriverReadsRepository } from "@/driver/reads/driver-reads.repository";

import { db } from "../../helpers/test-database";
import { insertTrackingSession } from "../deliveries/tracking/tracking.fixtures";
import {
  createIntegrationDeliveryOrganization,
  createRepositoryTestModule,
  resetIntegrationDatabase,
} from "../helpers/database-harness";

/** A stop whose only interesting field is its appointment. */
const scheduledStop = (
  deliveryId: string,
  position: number,
  appointmentStart: string | null,
  archivedAt: Date | null = null
) => ({
  deliveryId,
  position,
  type: "pickup" as const,
  timeZone: "UTC",
  appointmentStart: appointmentStart ? new Date(appointmentStart) : null,
  archivedAt,
});

/** A stop placed at `coordinates`, or not yet geocoded when null. */
const placedStop = (
  deliveryId: string,
  position: number,
  type: "pickup" | "dropoff",
  coordinates: { latitude: number; longitude: number } | null
) => ({
  deliveryId,
  position,
  type,
  timeZone: "Europe/Skopje",
  latitude: coordinates?.latitude ?? null,
  longitude: coordinates?.longitude ?? null,
  geocodeStatus: coordinates ? ("resolved" as const) : ("pending" as const),
});

describe("driver reads repository (integration)", () => {
  let moduleRef: TestingModule;
  let reads: DriverReadsRepository;
  let owner: Awaited<ReturnType<typeof createIntegrationDeliveryOrganization>>;
  let driverId: string;
  let otherDriverId: string;
  let sequence: number;
  const email = "driver@roadvant.test";

  beforeAll(async () => {
    moduleRef = await createRepositoryTestModule([DriverReadsRepository]);
    reads = moduleRef.get(DriverReadsRepository);
  });

  beforeEach(async () => {
    await resetIntegrationDatabase();
    owner = await createIntegrationDeliveryOrganization();

    const drivers = await db
      .insert(users)
      .values([
        { name: "Driver", email },
        { name: "Other driver", email: "other@roadvant.test" },
      ])
      .returning();

    const [driver, otherDriver] = drivers;

    if (!driver || !otherDriver) {
      throw new Error("Missing driver fixtures");
    }

    driverId = driver.id;
    otherDriverId = otherDriver.id;
    sequence = 0;
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  async function fixture(
    status: typeof deliveries.$inferInsert.status,
    state: typeof driverRequests.$inferInsert.state,
    overrides: Partial<typeof driverRequests.$inferInsert> = {},
    completedAt: Date | null = null
  ) {
    sequence += 1;

    const [delivery] = await db
      .insert(deliveries)
      .values({
        organizationId: owner.organizationId,
        customerId: owner.customerId,
        createdBy: owner.userId,
        loadNumber: `READ-${sequence}`,
        status,
        completedAt,
      })
      .returning();

    if (!delivery) {
      throw new Error("Missing delivery fixture");
    }

    const [request] = await db
      .insert(driverRequests)
      .values({
        id: `00000000-0000-4000-8000-${String(sequence).padStart(12, "0")}`,
        deliveryId: delivery.id,
        senderId: owner.userId,
        email: email.toUpperCase(),
        state,
        matchedUserId: state === "accepted" ? driverId : null,
        createdAt: new Date("2026-10-01T12:00:00Z"),
        acceptedAt:
          state === "accepted" ? new Date("2026-10-02T12:00:00Z") : null,
        ...overrides,
      })
      .returning();

    if (!request) {
      throw new Error("Missing request fixture");
    }

    return request;
  }

  it("filters each view before pagination and uses matching totals", async () => {
    const first = await fixture("awaiting_driver", "pending");
    const second = await fixture("awaiting_driver", "pending");
    const active = await fixture("active", "accepted");
    const completed = await fixture("completed", "accepted");
    await fixture("cancelled", "accepted");
    await fixture("cancelled", "pending");
    await fixture("draft", "pending");
    await fixture("active", "pending");
    await fixture("awaiting_driver", "accepted");
    await fixture("active", "accepted", { matchedUserId: otherDriverId });

    await fixture("awaiting_driver", "pending", {
      email: "other@roadvant.test",
    });

    await fixture("awaiting_driver", "declined");
    await fixture("awaiting_driver", "revoked");

    const pending = await reads.listForDriver(
      driverId,
      email,
      1,
      1,
      "requests"
    );

    expect(pending.total).toBe(2);
    expect(pending.rows.map(({ request }) => request.id)).toEqual([second.id]);
    const next = await reads.listForDriver(driverId, email, 2, 1, "requests");
    expect(next.total).toBe(2);
    expect(next.rows.map(({ request }) => request.id)).toEqual([first.id]);

    const activePage = await reads.listForDriver(
      driverId,
      email,
      1,
      1,
      "active"
    );

    expect(activePage.total).toBe(1);

    expect(activePage.rows.map(({ request }) => request.id)).toEqual([
      active.id,
    ]);

    const history = await reads.listForDriver(driverId, email, 1, 1, "history");
    expect(history.total).toBe(1);

    expect(history.rows.map(({ request }) => request.id)).toEqual([
      completed.id,
    ]);

    const union = await reads.listForDriver(driverId, email, 1, 100);
    expect(union.total).toBe(4);

    expect(union.rows.map(({ request }) => request.id)).toEqual([
      completed.id,
      active.id,
      second.id,
      first.id,
    ]);
  });

  it("reads ordered live route stops only for the visible delivery batch", async () => {
    const visible = await fixture("awaiting_driver", "pending");

    const other = await fixture("awaiting_driver", "pending", {
      email: "other@roadvant.test",
    });

    await db.insert(deliveryStops).values([
      {
        deliveryId: visible.deliveryId,
        position: 2,
        type: "dropoff",
        city: "Cologne",
        timeZone: "Europe/Berlin",
      },
      {
        deliveryId: visible.deliveryId,
        position: 0,
        type: "pickup",
        city: "Rotterdam",
        timeZone: "Europe/Amsterdam",
      },
      {
        deliveryId: visible.deliveryId,
        position: 1,
        type: "pickup",
        city: "Deleted",
        timeZone: "UTC",
        archivedAt: new Date(),
      },
      {
        deliveryId: other.deliveryId,
        position: 0,
        type: "pickup",
        city: "Other driver",
        timeZone: "UTC",
      },
    ]);

    const stops = await reads.listRouteStops([visible.deliveryId]);
    expect(stops.map((stop) => stop.city)).toEqual(["Rotterdam", "Cologne"]);
    expect(await reads.listRouteStops([])).toEqual([]);
  });

  it("orders active by acceptance and history by completion with nulls last", async () => {
    const recent = await fixture("active", "accepted", {
      acceptedAt: new Date("2026-10-05T12:00:00Z"),
    });

    const older = await fixture("active", "accepted");

    const tied = await fixture("active", "accepted", {
      acceptedAt: new Date("2026-10-05T12:00:00Z"),
    });

    const legacy = await fixture("completed", "accepted");

    const completed = await fixture(
      "completed",
      "accepted",
      {},
      new Date("2026-10-04T12:00:00Z")
    );

    const completedTie = await fixture(
      "completed",
      "accepted",
      {},
      new Date("2026-10-04T12:00:00Z")
    );

    const latest = await fixture(
      "completed",
      "accepted",
      {},
      new Date("2026-10-06T12:00:00Z")
    );

    const active = await reads.listForDriver(driverId, email, 1, 100, "active");

    expect(active.rows.map(({ request }) => request.id)).toEqual([
      tied.id,
      recent.id,
      older.id,
    ]);

    const history = await reads.listForDriver(
      driverId,
      email,
      1,
      100,
      "history"
    );

    expect(history.rows.map(({ request }) => request.id)).toEqual([
      latest.id,
      completedTie.id,
      completed.id,
      legacy.id,
    ]);
  });

  it("orders upcoming deliveries by the first stop's appointment, soonest first, unscheduled last", async () => {
    const later = await fixture("active", "accepted");
    const sooner = await fixture("active", "accepted");
    const unscheduled = await fixture("active", "accepted");
    const archivedFirst = await fixture("active", "accepted");

    await db.insert(deliveryStops).values([
      // A later stop's earlier appointment must not count: only the first stop does.
      scheduledStop(later.deliveryId, 0, "2026-11-12T08:00:00Z"),
      scheduledStop(later.deliveryId, 1, "2026-11-10T08:00:00Z"),
      scheduledStop(sooner.deliveryId, 0, "2026-11-11T08:00:00Z"),
      scheduledStop(unscheduled.deliveryId, 0, null),
      // The removed first stop is ignored; the live first stop is unscheduled.
      scheduledStop(
        archivedFirst.deliveryId,
        0,
        "2026-11-01T08:00:00Z",
        new Date()
      ),
      scheduledStop(archivedFirst.deliveryId, 1, null),
    ]);

    const noStops = await fixture("active", "accepted");
    const active = await reads.listForDriver(driverId, email, 1, 100, "active");

    expect(active.rows.map(({ request }) => request.id)).toEqual([
      sooner.id,
      later.id,
      // Unscheduled ties fall back to acceptance (all equal here), then ID.
      noStops.id,
      archivedFirst.id,
      unscheduled.id,
    ]);
  });

  it("lists open requests whose first pickup is near the driver, nearest first", async () => {
    // Skopje is the driver; Tetovo ~35 km, Bitola ~115 km, Thessaloniki ~190 km.
    const skopje = { latitude: 41.9981, longitude: 21.4254 };
    const bitola = await fixture("awaiting_driver", "pending");
    const tetovo = await fixture("awaiting_driver", "pending");
    const farAway = await fixture("awaiting_driver", "pending");
    const unplaced = await fixture("awaiting_driver", "pending");
    const nearDropoffOnly = await fixture("awaiting_driver", "pending");

    const expired = await fixture("awaiting_driver", "pending", {
      sentAt: new Date("2020-01-01T00:00:00Z"),
      expiresAt: new Date("2020-01-02T00:00:00Z"),
    });

    await db.insert(deliveryStops).values([
      placedStop(bitola.deliveryId, 0, "pickup", {
        latitude: 41.0297,
        longitude: 21.3292,
      }),
      placedStop(tetovo.deliveryId, 0, "pickup", {
        latitude: 42.0106,
        longitude: 20.9714,
      }),
      // The second pickup is close, but only the first pickup counts.
      placedStop(farAway.deliveryId, 0, "pickup", {
        latitude: 40.6401,
        longitude: 22.9444,
      }),
      placedStop(farAway.deliveryId, 1, "pickup", skopje),
      placedStop(unplaced.deliveryId, 0, "pickup", null),
      placedStop(nearDropoffOnly.deliveryId, 0, "dropoff", skopje),
      placedStop(expired.deliveryId, 0, "pickup", skopje),
    ]);

    const near = await reads.listForDriver(
      driverId,
      email,
      1,
      100,
      "near_me",
      skopje
    );

    expect(near.total).toBe(2);

    expect(
      near.rows.map(({ request, pickupDistanceMeters }) => [
        request.id,
        Math.round((pickupDistanceMeters ?? 0) / 1000),
      ])
    ).toEqual([
      [tetovo.id, 38],
      [bitola.id, 108],
    ]);

    // Other views carry no distance.
    const all = await reads.listForDriver(driverId, email, 1, 100, "requests");

    expect(all.rows.every((row) => row.pickupDistanceMeters === null)).toBe(
      true
    );
  });

  it("retains accepted ownership after email changes and hides unverified pending requests", async () => {
    const accepted = await fixture("active", "accepted");
    await fixture("awaiting_driver", "pending");
    const unverified = await reads.listForDriver(driverId, null, 1, 100);
    expect(unverified.total).toBe(1);

    expect(unverified.rows.map(({ request }) => request.id)).toEqual([
      accepted.id,
    ]);

    const changedEmail = await reads.listForDriver(
      driverId,
      "changed@roadvant.test",
      1,
      100
    );

    expect(changedEmail.rows.map(({ request }) => request.id)).toEqual([
      accepted.id,
    ]);

    const other = await reads.listForDriver(
      otherDriverId,
      email,
      1,
      100,
      "active"
    );

    expect(other.total).toBe(0);
  });

  it("denies unavailable details even if a stale request state would otherwise allow access", async () => {
    const accepted = await fixture("active", "accepted");
    const pending = await fixture("awaiting_driver", "pending");
    const declined = await fixture("awaiting_driver", "declined");
    const revoked = await fixture("awaiting_driver", "revoked");

    expect(
      await reads.findForDriver(accepted.id, driverId, null)
    ).not.toBeNull();

    expect(
      await reads.findForDriver(accepted.id, otherDriverId, email)
    ).toBeNull();

    expect(await reads.findForDriver(pending.id, driverId, null)).toBeNull();
    expect(await reads.findForDriver(declined.id, driverId, email)).toBeNull();
    expect(await reads.findForDriver(revoked.id, driverId, email)).toBeNull();

    await db
      .update(deliveries)
      .set({ status: "cancelled" })
      .where(eq(deliveries.id, accepted.deliveryId));

    expect(await reads.findForDriver(accepted.id, driverId, email)).toBeNull();
  });

  it("returns only each listed assignment's latest tracking session", async () => {
    const tracked = await fixture("active", "accepted");
    const untracked = await fixture("active", "accepted");

    const session = (id: ReturnType<typeof randomUUID>, startedAt: string) =>
      insertTrackingSession({
        id,
        organizationId: owner.organizationId,
        deliveryId: tracked.deliveryId,
        requestId: tracked.id,
        driverId,
        installationId: randomUUID(),
        serverStartedAt: new Date(startedAt),
        clientStartedAt: new Date(startedAt),
      });

    const earlier = randomUUID();
    const latest = randomUUID();

    await session(earlier, "2026-10-29T08:00:00Z");

    await db.execute(
      sql`UPDATE delivery_tracking_sessions SET ended_at = server_started_at + interval '1 hour', end_reason = 'driver_stop' WHERE id = ${earlier}`
    );

    await session(latest, "2026-10-29T12:00:00Z");

    const sessions = await reads.listLatestTrackingSessions([
      tracked.id,
      untracked.id,
    ]);

    expect(sessions).toStrictEqual([
      expect.objectContaining({
        requestId: tracked.id,
        sessionId: latest,
        endedAt: null,
      }),
    ]);
  });
});
