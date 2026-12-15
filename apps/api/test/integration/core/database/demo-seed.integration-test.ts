import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";

import type { TestingModule } from "@nestjs/testing";
import { eq, isNull, max } from "drizzle-orm";

import { auth } from "@/auth/auth.cli";
import { ORGANIZATION_ROLES } from "@/auth/organization.permissions";
import {
  customers,
  accounts,
  deliveryActivityEvents,
  deliveries,
  deliveryStops,
  deliveryTrackingPoints,
  deliveryTrackingSessions,
  driverRequests,
  members,
  organizations,
  requestEmailDispatches,
  stopMilestoneHistory,
  users,
} from "@/core/database/schemas";
import { createSeedActors } from "@/core/database/seed/actors";
import { seedDeliveries } from "@/core/database/seed/graph";
import { activityDetailsSchema } from "@/deliveries/activity/activity.schema";
import { DeliveryListRowsRepository } from "@/deliveries/delivery/delivery-list-rows.repository";
import { DeliveryListRepository } from "@/deliveries/delivery/delivery-list.repository";
import { DriverReadsRepository } from "@/driver/reads/driver-reads.repository";
import { ALL_CUSTOMERS_SCOPE } from "@/teams/customer-scope/customer-scope";

import { db } from "../../../helpers/test-database";
import {
  createRepositoryTestModule,
  resetIntegrationDatabase,
} from "../../helpers/database-harness";

/** A list reader with no chat read markers. */
const LIST_VIEWER_ID = randomUUID();

const DEMO_PASSWORD = "Roadvant-demo-123!";
const REPO_ROOT = fileURLToPath(new URL("../../../../../../", import.meta.url));

function expectUnarchivedStops(
  stops: { archivedAt: Date | null; deliveryId: string }[],
  deliveryId: string | undefined,
  count: number
) {
  expect(
    stops.filter(
      (stop) => stop.deliveryId === deliveryId && stop.archivedAt === null
    )
  ).toHaveLength(count);
}

function runSeedCommand(
  demoPassword?: string,
  overrides: NodeJS.ProcessEnv = {},
  script: "db:seed" | "db:seed:refresh" = "db:seed"
) {
  const environment: NodeJS.ProcessEnv = {
    ...process.env,
    DOTENV_CONFIG_PATH: "/dev/null",
    // Nothing listens here, so the seed's storage upload fails fast instead of reaching AWS.
    OBJECT_STORAGE_ENDPOINT: "http://127.0.0.1:9",
    POSTGRES_SEEDING: "true",
    SEED_DEMO_PASSWORD: demoPassword || "",
    ...overrides,
  };

  const result = spawnSync("pnpm", ["--filter", "@roadvant/api", script], {
    cwd: REPO_ROOT,
    encoding: "utf-8",
    env: environment,
    maxBuffer: 1024 * 1024,
    stdio: ["ignore", "pipe", "pipe"],
  });

  return {
    code: result.status,
    output: `${result.stdout}${result.stderr}`,
  };
}

function assertSeededDeliveryRecords(
  seededDeliveries: (typeof deliveries.$inferSelect)[],
  stops: (typeof deliveryStops.$inferSelect)[],
  requests: (typeof driverRequests.$inferSelect)[],
  dispatches: (typeof requestEmailDispatches.$inferSelect)[],
  history: (typeof stopMilestoneHistory.$inferSelect)[],
  events: (typeof deliveryActivityEvents.$inferSelect)[]
) {
  const namedIds = new Set(
    seededDeliveries
      .filter((delivery) =>
        [
          "CRF-10481",
          "CRF-10482",
          "CRF-10483",
          "CRF-10484",
          "CRF-10485",
          "CRF-10486",
        ].includes(delivery.loadNumber)
      )
      .map((delivery) => delivery.id)
  );

  expect(
    requests.filter((request) => namedIds.has(request.deliveryId))
  ).toHaveLength(5);

  expect(
    dispatches
      .filter((dispatch) =>
        requests.some(
          (request) =>
            request.id === dispatch.requestId &&
            namedIds.has(request.deliveryId)
        )
      )
      .map((dispatch) => dispatch.status)
      .toSorted()
  ).toEqual(["failed", "sent", "sent", "sent", "sent"]);

  expect(dispatches.every((dispatch) => dispatch.attemptCount > 0)).toBe(true);

  expect(
    dispatches.every(
      (dispatch) =>
        dispatch.status !== "queued" && dispatch.status !== "sending"
    )
  ).toBe(true);

  const failedDispatch = dispatches.find(
    (dispatch) => dispatch.status === "failed"
  );

  const failedRequest = requests.find(
    (request) => request.id === failedDispatch?.requestId
  );

  expect(failedRequest?.state).toBe("pending");
  expect(failedDispatch?.lastAttemptAt).toBeInstanceOf(Date);
  expect(failedDispatch?.failureSummary).toEqual(expect.any(String));

  const activeRequests = requests.filter((request) =>
    ["pending", "accepted"].includes(request.state)
  );

  expect(
    new Set(activeRequests.map((request) => request.deliveryId)).size
  ).toBe(activeRequests.length);

  const completedDelivery = seededDeliveries.find(
    (delivery) => delivery.loadNumber === "CRF-10485"
  );

  const completedStops = stops.filter(
    (stop) => stop.deliveryId === completedDelivery?.id
  );

  expect(completedStops).toHaveLength(2);

  expect(
    completedStops.every(
      (stop) => stop.arrivedAt !== null && stop.departedAt !== null
    )
  ).toBe(true);

  const cancelledDelivery = seededDeliveries.find(
    (delivery) => delivery.loadNumber === "CRF-10486"
  );

  expectUnarchivedStops(stops, cancelledDelivery?.id, 2);

  expect(stops.filter((stop) => namedIds.has(stop.deliveryId))).toHaveLength(
    12
  );

  expect(history.length).toBeGreaterThan(0);
  expect(events.length).toBeGreaterThan(history.length);

  expect(
    events.every(
      (event) => activityDetailsSchema.safeParse(event.details).success
    )
  ).toBe(true);

  expect(
    stops.filter((stop) => stop.departedAt !== null && stop.arrivedAt === null)
  ).toHaveLength(0);
}

/** How long ago the newest fix of any open tracking session was taken. */
async function lastLiveFixAgeMs() {
  const [row] = await db
    .select({ latest: max(deliveryTrackingPoints.capturedAt) })
    .from(deliveryTrackingPoints)
    .innerJoin(
      deliveryTrackingSessions,
      eq(deliveryTrackingSessions.id, deliveryTrackingPoints.sessionId)
    )
    .where(isNull(deliveryTrackingSessions.endedAt));

  return Date.now() - (row?.latest?.getTime() ?? 0);
}

function readStopTimes() {
  return db
    .select({
      id: deliveryStops.id,
      appointmentStart: deliveryStops.appointmentStart,
      arrivedAt: deliveryStops.arrivedAt,
    })
    .from(deliveryStops);
}

async function readSeedSnapshot() {
  const [
    userRows,
    accountRows,
    organizationRows,
    memberRows,
    deliveryRows,
    stopRows,
    requestRows,
    dispatchRows,
    milestoneRows,
    activityRows,
  ] = await Promise.all([
    db.select().from(users),
    db.select().from(accounts),
    db.select().from(organizations),
    db.select().from(members),
    db.select().from(deliveries),
    db.select().from(deliveryStops),
    db.select().from(driverRequests),
    db.select().from(requestEmailDispatches),
    db.select().from(stopMilestoneHistory),
    db.select().from(deliveryActivityEvents),
  ]);

  const organizationSlugById = new Map(
    organizationRows.map((row) => [row.id, row.slug])
  );

  const userEmailById = new Map(userRows.map((row) => [row.id, row.email]));
  const deliveryById = new Map(deliveryRows.map((row) => [row.id, row]));
  const statusCounts = new Map<string, number>();

  for (const delivery of deliveryRows) {
    const key = `${organizationSlugById.get(delivery.organizationId)}:${delivery.status}`;
    statusCounts.set(key, (statusCounts.get(key) ?? 0) + 1);
  }

  return {
    counts: {
      accounts: accountRows.length,
      activityEvents: activityRows.length,
      deliveries: deliveryRows.length,
      dispatches: dispatchRows.length,
      members: memberRows.length,
      milestones: milestoneRows.length,
      organizations: organizationRows.length,
      requests: requestRows.length,
      stops: stopRows.length,
      users: userRows.length,
    },
    deliveryStatuses: [...statusCounts.entries()].toSorted(([left], [right]) =>
      left.localeCompare(right)
    ),
    dispatchStatuses: dispatchRows.map((row) => row.status).toSorted(),
    deliveries: deliveryRows
      .map(
        (row) =>
          `${organizationSlugById.get(row.organizationId)}:${row.loadNumber}:${row.status}`
      )
      .toSorted(),
    members: memberRows
      .map(
        (row) =>
          `${organizationSlugById.get(row.organizationId)}:${userEmailById.get(row.userId)}:${row.role}`
      )
      .toSorted(),
    organizations: organizationRows.map((row) => row.slug).toSorted(),
    requests: requestRows
      .map(
        (row) =>
          `${deliveryById.get(row.deliveryId)?.loadNumber}:${row.email}:${row.state}`
      )
      .toSorted(),
  };
}

describe("demo seed (integration)", () => {
  let moduleRef: TestingModule;
  let deliveryList: DeliveryListRepository;
  let driverRequestsRead: DriverReadsRepository;

  beforeAll(async () => {
    moduleRef = await createRepositoryTestModule([
      DeliveryListRepository,
      DeliveryListRowsRepository,
      DriverReadsRepository,
    ]);

    deliveryList = moduleRef.get(DeliveryListRepository);
    driverRequestsRead = moduleRef.get(DriverReadsRepository);
  });

  beforeEach(async () => {
    await resetIntegrationDatabase();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  it("provides two pages of requests and history for the main driver", async () => {
    const now = new Date("2026-09-25T12:00:00.000Z");
    // Seeded offers expire relative to the seed time, so read at that time.
    vi.useFakeTimers({ now, toFake: ["Date"] });
    const actors = await createSeedActors(now, DEMO_PASSWORD);
    await seedDeliveries(actors, now);

    const pages = await Promise.all(
      (["requests", "history"] as const).map(async (view) => {
        const [first, second] = await Promise.all([
          driverRequestsRead.listForDriver(
            actors.driver.id,
            actors.driver.email,
            1,
            20,
            view
          ),
          driverRequestsRead.listForDriver(
            actors.driver.id,
            actors.driver.email,
            2,
            20,
            view
          ),
        ]);

        return { first, second };
      })
    );

    for (const { first, second } of pages) {
      expect(first.total).toBe(23);
      expect(first.rows).toHaveLength(20);
      expect(second.total).toBe(23);
      expect(second.rows).toHaveLength(3);

      expect(
        new Set(
          [...first.rows, ...second.rows].map(({ request }) => request.id)
        ).size
      ).toBe(23);
    }

    const active = await driverRequestsRead.listForDriver(
      actors.driver.id,
      actors.driver.email,
      1,
      20,
      "active"
    );

    expect(active.total).toBe(6);
  });

  it("keeps driver personas isolated and accepted work visible without verification", async () => {
    const now = new Date("2026-09-25T12:00:00.000Z");
    // Seeded offers expire relative to the seed time, so read at that time.
    vi.useFakeTimers({ now, toFake: ["Date"] });
    const actors = await createSeedActors(now, DEMO_PASSWORD);
    await seedDeliveries(actors, now);

    const people = [
      actors.driver,
      actors.secondDriver,
      actors.unverifiedDriver,
      actors.emptyDriver,
    ];

    const memberships = await db.select().from(members);

    expect(
      memberships.filter((member) =>
        people.some((person) => person.id === member.userId)
      )
    ).toHaveLength(0);

    const results = await Promise.all(
      people.map(async (actor) => {
        const verifiedEmail =
          actor.id === actors.unverifiedDriver.id ? null : actor.email;

        return await Promise.all(
          (["requests", "active", "history"] as const).map((view) =>
            driverRequestsRead.listForDriver(
              actor.id,
              verifiedEmail,
              1,
              100,
              view
            )
          )
        );
      })
    );

    expect(results.map((views) => views.map((result) => result.total))).toEqual(
      [
        [23, 6, 23],
        [2, 1, 1],
        [0, 1, 1],
        [0, 0, 0],
      ]
    );

    const mainIds = new Set(
      results[0]?.flatMap((result) =>
        result.rows.map(({ request }) => request.id)
      )
    );

    expect(
      results
        .slice(1)
        .flatMap((views) => views.flatMap((result) => result.rows))
        .some(({ request }) => mainIds.has(request.id))
    ).toBe(false);

    const verifiedInbox = await driverRequestsRead.listForDriver(
      actors.unverifiedDriver.id,
      actors.unverifiedDriver.email,
      1,
      20,
      "requests"
    );

    expect(verifiedInbox.total).toBe(1);
    const requests = await db.select().from(driverRequests);

    const hidden = requests.filter(
      (request) =>
        request.email === actors.driver.email &&
        ["declined", "revoked"].includes(request.state)
    );

    expect(hidden).toHaveLength(3);

    const hiddenDetails = await Promise.all(
      hidden.map((request) =>
        driverRequestsRead.findForDriver(
          request.id,
          actors.driver.id,
          actors.driver.email
        )
      )
    );

    expect(hiddenDetails).toEqual([null, null, null]);

    const reassigned = requests.find(
      (request) =>
        request.email === actors.secondDriver.email &&
        hidden.some((old) => old.deliveryId === request.deliveryId)
    );

    expect(reassigned).toBeDefined();

    if (!reassigned) {
      throw new Error("Reassigned request missing");
    }

    expect(
      await driverRequestsRead.findForDriver(
        reassigned.id,
        actors.driver.id,
        actors.driver.email
      )
    ).toBeNull();

    expect(
      await driverRequestsRead.findForDriver(
        reassigned.id,
        actors.secondDriver.id,
        actors.secondDriver.email
      )
    ).not.toBeNull();
  });

  it("seeds coherent freight timelines and appointment edge cases", async () => {
    const now = new Date("2026-09-25T12:00:00.000Z");
    const actors = await createSeedActors(now, DEMO_PASSWORD);
    await seedDeliveries(actors, now);
    const loads = await db.select().from(deliveries);
    const stops = await db.select().from(deliveryStops);
    const requests = await db.select().from(driverRequests);

    for (const load of loads) {
      const request = requests.find(
        (row) => row.deliveryId === load.id && row.state === "accepted"
      );

      const plan = stops
        .filter((stop) => stop.deliveryId === load.id)
        .toSorted((left, right) => left.position - right.position);

      const completed = load.status === "completed";

      if (request?.acceptedAt) {
        expect(request.acceptedAt.getTime()).toBeGreaterThanOrEqual(
          load.createdAt.getTime()
        );
      }

      for (const stop of plan) {
        if (completed) {
          expect(stop.departedAt).toBeInstanceOf(Date);

          expect(stop.departedAt?.getTime() ?? Infinity).toBeLessThanOrEqual(
            load.completedAt?.getTime() ?? -Infinity
          );
        }

        if (stop.arrivedAt && request?.acceptedAt) {
          expect(stop.arrivedAt.getTime()).toBeGreaterThanOrEqual(
            request.acceptedAt.getTime()
          );
        }

        if (load.status === "awaiting_driver" && stop.appointmentStart) {
          expect(stop.appointmentStart.getTime()).toBeGreaterThan(
            now.getTime()
          );
        }
      }
    }

    const planFor = (number: string) =>
      stops
        .filter(
          (stop) =>
            stop.deliveryId ===
            loads.find((load) => load.loadNumber === number)?.id
        )
        .toSorted((left, right) => left.position - right.position);

    expect(planFor("CRF-10493").map((stop) => stop.type)).toEqual([
      "pickup",
      "pickup",
      "dropoff",
    ]);

    expect(planFor("BLR-20495")[1]).toMatchObject({
      street: null,
      instructions: null,
      appointmentStart: null,
      appointmentEnd: null,
    });

    expect(planFor("CRF-10496")[0]).toMatchObject({
      appointmentStart: expect.any(Date),
      appointmentEnd: null,
    });

    expect(planFor("CRF-10497")[1]).toMatchObject({
      appointmentStart: null,
      appointmentEnd: expect.any(Date),
    });

    const [overnight] = planFor("CRF-10498");

    if (!overnight?.appointmentStart || !overnight.appointmentEnd) {
      throw new Error("Overnight appointment missing");
    }

    const formatter = new Intl.DateTimeFormat("en-CA", {
      timeZone: overnight.timeZone,
      dateStyle: "short",
    });

    expect(formatter.format(overnight.appointmentStart)).not.toBe(
      formatter.format(overnight.appointmentEnd)
    );
  });

  it("creates password-bearing accounts for the admin and seed personas", async () => {
    const actors = await createSeedActors(
      new Date("2026-09-25T12:00:00.000Z"),
      DEMO_PASSWORD
    );

    expect(actors.admin.email).toBe(process.env.ADMIN_EMAIL);

    const seededActors = [
      actors.admin,
      actors.broker,
      actors.manager,
      actors.dispatcher,
      actors.accounting,
      actors.driver,
      actors.secondDriver,
      actors.unverifiedDriver,
      actors.emptyDriver,
    ];

    const credentials = await Promise.all(
      seededActors.map(async (actor) => {
        const [user] = await db
          .select({
            emailVerified: users.emailVerified,
            id: users.id,
            name: users.name,
            email: users.email,
          })
          .from(users)
          .where(eq(users.id, actor.id));

        const [account] = await db
          .select({ password: accounts.password })
          .from(accounts)
          .where(eq(accounts.userId, actor.id));

        return { account, actor, user };
      })
    );

    for (const { account, actor, user } of credentials) {
      expect(user).toBeDefined();
      expect(account?.password).toEqual(expect.any(String));

      if (actor.id !== actors.admin.id) {
        expect(user?.name.toLowerCase().replaceAll(" ", ".")).toBe(
          actor.email.split("@")[0]
        );
      }

      if (
        [
          actors.driver.id,
          actors.secondDriver.id,
          actors.emptyDriver.id,
        ].includes(actor.id)
      ) {
        expect(user?.emailVerified).toBe(true);
      }

      if (actor.id === actors.unverifiedDriver.id) {
        expect(user?.emailVerified).toBe(false);
      }
    }

    const signInResults = await Promise.all(
      seededActors.map((actor) =>
        auth.api.signInEmail({
          body: {
            email: actor.email,
            password:
              actor.id === actors.admin.id
                ? (process.env.ADMIN_PASSWORD ?? "")
                : DEMO_PASSWORD,
          },
        })
      )
    );

    expect(signInResults.every((result) => result.token)).toBe(true);
  });

  it("seeds tenant-owned customers", async () => {
    const actors = await createSeedActors(
      new Date("2026-09-25T12:00:00.000Z"),
      DEMO_PASSWORD
    );

    await seedDeliveries(actors, new Date("2026-09-25T12:00:00.000Z"));

    const rows = await db
      .select()
      .from(deliveries)
      .innerJoin(customers, eq(deliveries.customerId, customers.id));

    expect(rows.length).toBeGreaterThan(0);

    expect(
      rows.every(
        (row) => row.deliveries.organizationId === row.customers.organizationId
      )
    ).toBe(true);
  });

  it("creates the intended tenant roles with one owner per organization", async () => {
    const actors = await createSeedActors(
      new Date("2026-09-25T12:00:00.000Z"),
      DEMO_PASSWORD
    );

    const seededOrganizations = await db
      .select({ id: organizations.id, slug: organizations.slug })
      .from(organizations);

    const primary = seededOrganizations.find(
      (organization) => organization.slug === "cedar-ridge-freight"
    );

    const secondary = seededOrganizations.find(
      (organization) => organization.slug === "blue-river-logistics"
    );

    expect(primary).toBeDefined();
    expect(secondary).toBeDefined();

    if (!(primary && secondary)) {
      return;
    }

    const memberships = await db.select().from(members);

    const primaryMembers = memberships.filter(
      (membership) => membership.organizationId === primary.id
    );

    const secondaryMembers = memberships.filter(
      (membership) => membership.organizationId === secondary.id
    );

    expect(
      primaryMembers.filter((membership) => membership.role === "owner")
    ).toHaveLength(1);

    expect(
      secondaryMembers.filter((membership) => membership.role === "owner")
    ).toHaveLength(1);

    expect(primaryMembers).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ role: "owner", userId: actors.admin.id }),
        expect.objectContaining({ role: "broker", userId: actors.broker.id }),
        expect.objectContaining({ role: "manager", userId: actors.manager.id }),
        expect.objectContaining({
          role: "dispatcher",
          userId: actors.dispatcher.id,
        }),
        expect.objectContaining({
          role: "accounting",
          userId: actors.accounting.id,
        }),
      ])
    );

    expect(secondaryMembers).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ role: "owner", userId: actors.broker.id }),
        expect.objectContaining({ role: "manager", userId: actors.manager.id }),
      ])
    );

    expect(
      memberships.every((membership) =>
        ORGANIZATION_ROLES.includes(membership.role)
      )
    ).toBe(true);

    expect(
      primaryMembers.filter(
        (membership) => membership.userId === actors.broker.id
      )
    ).toHaveLength(1);

    expect(
      secondaryMembers.filter(
        (membership) => membership.userId === actors.broker.id
      )
    ).toHaveLength(1);
  });

  it("seeds coherent named delivery scenarios, timelines, and pagination rows", async () => {
    const now = new Date("2026-09-25T12:00:00.000Z");
    const actors = await createSeedActors(now, DEMO_PASSWORD);
    const summary = await seedDeliveries(actors, now);

    const primaryRows = await deliveryList.list(
      actors.organizations.primary,
      LIST_VIEWER_ID,
      ALL_CUSTOMERS_SCOPE,
      {
        page: 1,
        pageSize: 100,
        sort: "desc",
        sortBy: "updatedAt",
      }
    );

    const secondaryRows = await deliveryList.list(
      actors.organizations.secondary,
      LIST_VIEWER_ID,
      ALL_CUSTOMERS_SCOPE,
      {
        page: 1,
        pageSize: 100,
        sort: "desc",
        sortBy: "updatedAt",
      }
    );

    const primaryByLoadNumber = new Map(
      primaryRows.data.map((row) => [row.loadNumber, row])
    );

    const scenarioExpectations = [
      ["CRF-10481", "draft", null],
      ["CRF-10482", "awaiting_driver", "pending"],
      ["CRF-10483", "awaiting_driver", "pending"],
      ["CRF-10484", "active", "accepted"],
      ["CRF-10485", "completed", "accepted"],
      ["CRF-10486", "cancelled", null],
    ] as const;

    for (const [loadNumber, status, requestState] of scenarioExpectations) {
      const row = primaryByLoadNumber.get(loadNumber);
      expect(row?.status).toBe(status);
      expect(row?.currentRequest?.state ?? null).toBe(requestState);
    }

    expect(primaryByLoadNumber.get("CRF-10481")?.nextStop).toBeNull();
    expect(primaryByLoadNumber.get("CRF-10482")?.nextStop?.position).toBe(0);
    expect(primaryByLoadNumber.get("CRF-10483")?.nextStop?.position).toBe(0);
    expect(primaryByLoadNumber.get("CRF-10484")?.nextStop?.position).toBe(1);
    expect(primaryByLoadNumber.get("CRF-10485")?.nextStop).toBeNull();
    expect(primaryByLoadNumber.get("CRF-10486")?.nextStop?.position).toBe(0);

    expect(
      secondaryRows.data.find((row) => row.loadNumber === "CRF-10481")?.nextStop
        ?.position
    ).toBe(0);

    // Each organization lists only its own loads; the busy day is the primary's.
    expect(primaryRows.total + secondaryRows.total).toBe(
      summary.rowCounts.deliveries
    );

    expect(
      secondaryRows.data.filter((row) => row.loadNumber.startsWith("CRF-106"))
    ).toEqual([]);

    expect(
      primaryRows.data.filter((row) => row.loadNumber.startsWith("CRF-106"))
        .length
    ).toBeGreaterThanOrEqual(15);

    const seededDeliveries = await db.select().from(deliveries);
    const stops = await db.select().from(deliveryStops);
    const requests = await db.select().from(driverRequests);
    const dispatches = await db.select().from(requestEmailDispatches);
    const history = await db.select().from(stopMilestoneHistory);
    const events = await db.select().from(deliveryActivityEvents);

    assertSeededDeliveryRecords(
      seededDeliveries,
      stops,
      requests,
      dispatches,
      history,
      events
    );

    const inbox = await driverRequestsRead.listForDriver(
      actors.driver.id,
      actors.driver.email,
      1,
      100
    );

    expect(inbox.rows.map(({ request }) => request.email)).not.toContain(
      "noah.williams@redwoodtransport.test"
    );

    expect(
      inbox.rows.some(({ request }) => request.email === actors.driver.email)
    ).toBe(true);

    const secondTenantDuplicate = await db
      .select({ id: deliveries.id })
      .from(deliveries)
      .where(eq(deliveries.loadNumber, "CRF-10481"));

    expect(secondTenantDuplicate).toHaveLength(2);
  });

  it("is repeatable and rejects a missing demo password before reset", async () => {
    const firstRun = runSeedCommand(DEMO_PASSWORD, { REDIS_PORT: "1" });
    expect(firstRun.code).toBe(0);
    const firstSnapshot = await readSeedSnapshot();
    const secondRun = runSeedCommand(DEMO_PASSWORD);
    expect(secondRun.code).toBe(0);
    const secondSnapshot = await readSeedSnapshot();

    expect(secondSnapshot).toEqual(firstSnapshot);
    expect(firstRun.output).toContain("Seed login emails:");
    expect(firstRun.output).toContain("cedar-ridge-freight");

    expect(firstRun.output).toMatch(
      /Rows: users=9, accounts=9, organizations=2, members=7, .*deliveries=\d+/u
    );

    // The database seed completes without storage and says how to get the files.
    expect(firstRun.output).toContain(
      "Could not upload placeholder files to object storage"
    );

    expect(firstRun.output).toContain("olivia.bennett@cedarridge.test");
    expect(firstRun.output).toContain("marcus.reed@cedarridge.test");
    expect(firstRun.output).toContain("sophie.turner@cedarridge.test");
    expect(firstRun.output).toContain("daniel.carter@cedarridge.test");
    expect(firstRun.output).not.toContain(DEMO_PASSWORD);

    await db.insert(users).values({
      email: "seed-guard-sentinel@roadvant.test",
      name: "Seed guard sentinel",
    });

    const rejectedRun = runSeedCommand();
    expect(rejectedRun.code).not.toBe(0);

    const sentinel = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, "seed-guard-sentinel@roadvant.test"));

    expect(sentinel).toHaveLength(1);
  });

  it("moves an old seed forward to now, and refuses where seeding is refused", async () => {
    const seededAt = new Date(Date.now() - 26 * 60 * 60_000);
    const actors = await createSeedActors(seededAt, DEMO_PASSWORD);
    await seedDeliveries(actors, seededAt);

    const before = await readStopTimes();
    expect(await lastLiveFixAgeMs()).toBeGreaterThan(25 * 60 * 60_000);

    const refused = runSeedCommand(undefined, {}, "db:seed:refresh");
    expect(refused.code).not.toBe(0);
    expect(await lastLiveFixAgeMs()).toBeGreaterThan(25 * 60 * 60_000);

    const refreshed = runSeedCommand(DEMO_PASSWORD, {}, "db:seed:refresh");
    expect(refreshed.code).toBe(0);
    expect(refreshed.output).not.toContain(DEMO_PASSWORD);
    expect(await lastLiveFixAgeMs()).toBeLessThan(15 * 60_000);

    // Every stop moved by the same amount, so the day keeps its shape.
    const refreshedStops = await readStopTimes();
    const after = new Map(refreshedStops.map((stop) => [stop.id, stop]));

    const shifts = new Set(
      before.flatMap((stop) => {
        const moved = after.get(stop.id);

        return [
          [stop.appointmentStart, moved?.appointmentStart],
          [stop.arrivedAt, moved?.arrivedAt],
        ].flatMap(([from, to]) =>
          from && to ? [to.getTime() - from.getTime()] : []
        );
      })
    );

    expect(shifts.size).toBe(1);
  });

  it("reports how to recover when fixture creation fails after reset", () => {
    const result = runSeedCommand(DEMO_PASSWORD, {
      ADMIN_EMAIL: "olivia.bennett@cedarridge.test",
    });

    expect(result.code).not.toBe(0);

    expect(result.output).toContain(
      "database may contain incomplete demo data"
    );

    expect(result.output).toContain("rerun pnpm db:seed");
  });

  it("restores the configured admin credential after a reseed reset", async () => {
    await createSeedActors(new Date("2026-09-25T12:00:00.000Z"), DEMO_PASSWORD);
    await resetIntegrationDatabase();

    const actors = await createSeedActors(
      new Date("2026-09-25T12:00:00.000Z"),
      DEMO_PASSWORD
    );

    const [adminAccount] = await db
      .select({ password: accounts.password })
      .from(accounts)
      .where(eq(accounts.userId, actors.admin.id));

    expect(adminAccount?.password).toEqual(expect.any(String));
  });
});
