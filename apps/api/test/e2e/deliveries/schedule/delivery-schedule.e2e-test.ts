import request from "supertest";
import { z } from "zod";

import { createDeliveriesHarness } from "../../helpers/deliveries-harness";
import { createMemberSession } from "../../helpers/organization-member";

const HOUR_MS = 60 * 60_000;
const DAY_MS = 24 * HOUR_MS;

/** New organizations keep the default zone, which the range's days follow. */
const ORGANIZATION_TIME_ZONE = "America/Chicago";

const scheduleSchema = z.object({
  timeZone: z.string(),
  drivers: z.array(z.strictObject({ id: z.uuid(), name: z.string() })),
  data: z.array(
    z
      .object({
        id: z.uuid(),
        loadNumber: z.string(),
        status: z.string(),
        startAt: z.iso.datetime(),
        endAt: z.iso.datetime(),
        assignment: z
          .object({
            kind: z.enum(["driver", "outside", "unassigned"]),
            rosterDriverId: z.uuid().optional(),
            name: z.string().nullable().optional(),
          })
          .loose(),
      })
      .loose()
  ),
});

/** The calendar day of `instant` on the organization's calendar. */
function organizationDay(instant: number) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: ORGANIZATION_TIME_ZONE,
  }).format(instant);
}

/** A pickup and a drop-off, each with a one-hour window. */
function datedStops(pickupAt: number, dropoffAt: number) {
  const window = (startAt: number) => ({
    appointmentEnd: new Date(startAt + HOUR_MS).toISOString(),
    appointmentStart: new Date(startAt).toISOString(),
  });

  return [
    {
      type: "pickup" as const,
      locationName: "Origin",
      street: "1 Main",
      city: "Skopje",
      country: "MK",
      timeZone: "Europe/Skopje",
      ...window(pickupAt),
    },
    {
      type: "dropoff" as const,
      locationName: "Destination",
      street: "2 Main",
      city: "Ohrid",
      country: "MK",
      timeZone: "Europe/Skopje",
      ...window(dropoffAt),
    },
  ];
}

describe("delivery schedule (e2e)", () => {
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

  const http = () => request(harness.app.getHttpServer());

  function schedule(from: string, to: string, cookie = harness.brokerCookie) {
    return http()
      .get("/api/v1/deliveries/schedule")
      .query({ from, to })
      .set("Cookie", cookie);
  }

  async function loadNumbers(from: string, to: string, cookie?: string) {
    const response = await schedule(from, to, cookie).expect(200);

    return scheduleSchema
      .parse(response.body)
      .data.map(({ loadNumber }) => loadNumber);
  }

  it("lists a planned load on the days it is on the road, and on no other", async () => {
    // Noon, so the day is the same on any calendar the range could follow.
    const pickupAt = Date.now() + 5 * DAY_MS;
    const dropoffAt = pickupAt + DAY_MS;

    await harness.createDelivery("SCHED-1", datedStops(pickupAt, dropoffAt));
    // No dated stop: it cannot be placed on a day.
    await harness.createDelivery("SCHED-UNDATED");

    const pickupDay = organizationDay(pickupAt);
    const dropoffDay = organizationDay(dropoffAt + HOUR_MS);

    await expect(loadNumbers(pickupDay, pickupDay)).resolves.toEqual([
      "SCHED-1",
    ]);

    await expect(loadNumbers(dropoffDay, dropoffDay)).resolves.toEqual([
      "SCHED-1",
    ]);

    await expect(
      loadNumbers(
        organizationDay(pickupAt - 3 * DAY_MS),
        organizationDay(pickupAt - 2 * DAY_MS)
      )
    ).resolves.toEqual([]);

    await expect(
      loadNumbers(
        organizationDay(dropoffAt + 2 * DAY_MS),
        organizationDay(dropoffAt + 3 * DAY_MS)
      )
    ).resolves.toEqual([]);
  });

  it("keeps a load that is out for a driver on today, past its window, with who was asked", async () => {
    const pickupAt = Date.now() - 3 * DAY_MS;

    const overdue = await harness.createDelivery(
      "SCHED-OVERDUE",
      datedStops(pickupAt, pickupAt + 6 * HOUR_MS)
    );

    // A draft with the same dates stays on its planned days only.
    await harness.createDelivery(
      "SCHED-DRAFT",
      datedStops(pickupAt, pickupAt + 6 * HOUR_MS)
    );

    await harness.send(overdue.id, "driver@outside.test");

    const today = organizationDay(Date.now());
    const response = await schedule(today, today).expect(200);
    const { data, timeZone } = scheduleSchema.parse(response.body);

    expect(timeZone).toBe(ORGANIZATION_TIME_ZONE);
    expect(data).toHaveLength(1);

    expect(data[0]).toMatchObject({
      assignment: { kind: "outside", name: "driver@outside.test" },
      loadNumber: "SCHED-OVERDUE",
      status: "awaiting_driver",
    });

    expect(Date.parse(data[0]?.endAt ?? "")).toBeGreaterThan(
      Date.now() - HOUR_MS
    );
  });

  async function createRosterDriver(name: string, email: string) {
    const driver = await http()
      .post("/api/v1/roster-drivers")
      .set("Cookie", harness.brokerCookie)
      .send({ name, email })
      .expect(201);

    return z.object({ id: z.uuid() }).parse(driver.body).id;
  }

  it("puts a load on its own driver's row, leaves a planned one unassigned and lists the free drivers too", async () => {
    const pickupAt = Date.now() + 2 * DAY_MS;
    const stops = datedStops(pickupAt, pickupAt + 6 * HOUR_MS);

    const rosterDriverId = await createRosterDriver(
      "Maya Patel",
      "maya@fleet.test"
    );

    // Nothing on: a free driver is who the schedule is read for.
    const freeDriverId = await createRosterDriver(
      "jamal Reed",
      "jamal@fleet.test"
    );

    const retiredId = await createRosterDriver("Retired", "retired@fleet.test");

    await http()
      .post(`/api/v1/roster-drivers/${retiredId}/archive`)
      .set("Cookie", harness.brokerCookie)
      .expect(200);

    const own = await harness.createDelivery("SCHED-OWN", stops);

    await harness.createDelivery("SCHED-OPEN", stops);

    await http()
      .post(`/api/v1/deliveries/${own.id}/requests`)
      .set("Cookie", harness.brokerCookie)
      .send({ rosterDriverId })
      .expect(201);

    const day = organizationDay(pickupAt);
    const response = await schedule(day, day).expect(200);

    const { data, drivers } = scheduleSchema.parse(response.body);

    const byNumber = new Map(
      data.map((load) => [load.loadNumber, load.assignment])
    );

    // By name whatever its case; an archived driver with no load has no row.
    expect(drivers).toStrictEqual([
      { id: freeDriverId, name: "jamal Reed" },
      { id: rosterDriverId, name: "Maya Patel" },
    ]);

    expect(byNumber.get("SCHED-OWN")).toMatchObject({
      kind: "driver",
      rosterDriverId,
    });

    expect(byNumber.get("SCHED-OPEN")).toMatchObject({ kind: "unassigned" });
  });

  it("shows a member only the loads of customers their teams cover", async () => {
    const pickupAt = Date.now() + 2 * DAY_MS;

    await harness.createDelivery(
      "SCHED-SCOPED",
      datedStops(pickupAt, pickupAt + 6 * HOUR_MS)
    );

    // On no team, so no customer is theirs to see.
    const outsider = await createMemberSession(
      harness.app,
      harness.organizationId,
      "dispatcher",
      "outsider@roadvant.test",
      "teams"
    );

    const day = organizationDay(pickupAt);

    await expect(loadNumbers(day, day)).resolves.toEqual(["SCHED-SCOPED"]);
    await expect(loadNumbers(day, day, outsider.cookie)).resolves.toEqual([]);
  });

  it("refuses a range that ends before it starts or runs too long", async () => {
    await schedule("2026-12-10", "2026-12-09").expect(400);
    await schedule("2026-12-01", "2027-01-15").expect(400);
    await schedule("2026-12-01", "not-a-day").expect(400);
  });
});
