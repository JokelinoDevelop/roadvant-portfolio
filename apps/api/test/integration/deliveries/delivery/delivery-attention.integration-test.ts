import { randomUUID } from "node:crypto";

import type { TestingModule } from "@nestjs/testing";
import { eq } from "drizzle-orm";

import type { Delivery } from "@/core/database/schemas";
import {
  deliveries,
  deliveryStops,
  deliveryTrackingPoints,
  deliveryTrackingSessions,
  driverRequests,
  members,
  teamCustomers,
  teamMembers,
  teams,
  users,
} from "@/core/database/schemas";
import { DeliveryListRowsRepository } from "@/deliveries/delivery/delivery-list-rows.repository";
import { DeliveryListRepository } from "@/deliveries/delivery/delivery-list.repository";
import { ALL_CUSTOMERS_SCOPE } from "@/teams/customer-scope/customer-scope";
import type { CustomerScope } from "@/teams/customer-scope/customer-scope";

import { db } from "../../../helpers/test-database";
import {
  createIntegrationCustomer,
  createIntegrationDeliveryOrganization,
  createRepositoryTestModule,
  resetIntegrationDatabase,
} from "../../helpers/database-harness";

/** A list reader with no chat read markers. */
const LIST_VIEWER_ID = randomUUID();

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;

const attentionQuery = {
  page: 1,
  pageSize: 50,
  sort: "desc",
  sortBy: "updatedAt",
  view: "attention",
} as const;

type Owner = Awaited<ReturnType<typeof createIntegrationDeliveryOrganization>>;

const fromNow = (ms: number) => new Date(Date.now() + ms);

/** Where every fixture's next stop is. */
const STOP_LOCATION = { latitude: 41.5, longitude: -88.1 };

async function createDelivery(
  owner: Owner,
  loadNumber: string,
  status: Delivery["status"],
  stop: {
    start?: Date;
    end?: Date;
    arrivedAt?: Date;
  } = {}
) {
  const [delivery] = await db
    .insert(deliveries)
    .values({
      createdBy: owner.userId,
      customerId: owner.customerId,
      loadNumber,
      organizationId: owner.organizationId,
      status,
    })
    .returning();

  if (!delivery) {
    throw new Error("Delivery fixture was not created");
  }

  const [nextStop] = await db
    .insert(deliveryStops)
    .values({
      appointmentEnd: stop.end ?? null,
      appointmentStart: stop.start ?? null,
      arrivedAt: stop.arrivedAt ?? null,
      deliveryId: delivery.id,
      geocodeStatus: "resolved",
      latitude: STOP_LOCATION.latitude,
      longitude: STOP_LOCATION.longitude,
      position: 0,
      timeZone: "UTC",
      type: "pickup",
    })
    .returning({ id: deliveryStops.id });

  if (!nextStop) {
    throw new Error("Stop fixture was not created");
  }

  return { ...delivery, stopId: nextStop.id };
}

/** One open session per driver is allowed, so each tracked load gets its own. */
async function createDriver() {
  const id = randomUUID();

  const [driver] = await db
    .insert(users)
    .values({ email: `${id}@attention.test`, name: "Driver" })
    .returning({ id: users.id });

  if (!driver) {
    throw new Error("Driver fixture was not created");
  }

  return driver.id;
}

async function addRequest(
  owner: Owner,
  deliveryId: string,
  state: "pending" | "accepted" | "declined",
  expiresAt?: Date,
  driverId = owner.userId
) {
  const [request] = await db
    .insert(driverRequests)
    .values({
      acceptedAt: state === "accepted" ? new Date() : null,
      acceptedBy: state === "accepted" ? driverId : null,
      deliveryId,
      email: "driver@attention.test",
      expiresAt: expiresAt ?? null,
      matchedUserId: driverId,
      senderId: owner.userId,
      sentAt: fromNow(-2 * HOUR_MS),
      state,
    })
    .returning();

  if (!request) {
    throw new Error("Request fixture was not created");
  }

  return request;
}

/**
 * A stored route to a stop (at `stopLocation`, the stop's own by default),
 * measured from a point `pointAgoMs` old, or `null` for no route; and the
 * visit check made from that point.
 */
type StoredRoute = {
  stopId: string;
  pointAgoMs: number;
  drivingMinutes: number | null;
  stopLocation?: { latitude: number; longitude: number };
  unmarkedVisit?: boolean;
};

function storedRouteColumns(route: StoredRoute | undefined) {
  if (!route) {
    return {};
  }

  const pointAt = fromNow(-route.pointAgoMs);
  const location = route.stopLocation ?? STOP_LOCATION;

  const visit = {
    unmarkedVisitPointAt: route.unmarkedVisit ? pointAt : null,
    unmarkedVisitStopId: route.unmarkedVisit ? route.stopId : null,
  };

  if (route.drivingMinutes === null) {
    return visit;
  }

  return {
    ...visit,
    remainingDistanceMeters: route.drivingMinutes * 1000,
    remainingDurationSeconds: route.drivingMinutes * 60,
    remainingPointAt: pointAt,
    remainingStopId: route.stopId,
    remainingStopLatitude: location.latitude,
    remainingStopLongitude: location.longitude,
  };
}

async function trackFor(
  owner: Owner,
  deliveryId: string,
  lastPointAgoMs: number,
  route?: StoredRoute
) {
  const driverId = await createDriver();

  const request = await addRequest(
    owner,
    deliveryId,
    "accepted",
    undefined,
    driverId
  );

  const sessionId = randomUUID();
  const startedAt = fromNow(-3 * HOUR_MS);

  await db.insert(deliveryTrackingSessions).values({
    clientStartedAt: startedAt,
    deliveryId,
    driverId,
    id: sessionId,
    installationId: randomUUID(),
    organizationId: owner.organizationId,
    requestId: request.id,
    serverStartedAt: startedAt,
    ...storedRouteColumns(route),
  });

  const capturedAt = fromNow(-lastPointAgoMs);

  await db.insert(deliveryTrackingPoints).values({
    accuracy: 5,
    capturedAt,
    clientCapturedAt: capturedAt,
    latitude: 36,
    longitude: -86,
    sequence: 1,
    sessionId,
  });
}

describe("needs attention (integration)", () => {
  let moduleRef: TestingModule;
  let list: DeliveryListRepository;
  let owner: Owner;

  beforeAll(async () => {
    moduleRef = await createRepositoryTestModule([
      DeliveryListRepository,
      DeliveryListRowsRepository,
    ]);

    list = moduleRef.get(DeliveryListRepository);
  });

  beforeEach(async () => {
    await resetIntegrationDatabase();
    owner = await createIntegrationDeliveryOrganization();
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  async function attentionByLoad() {
    const page = await list.list(
      owner.organizationId,
      LIST_VIEWER_ID,
      ALL_CUSTOMERS_SCOPE,
      attentionQuery
    );

    return {
      rows: new Map(page.data.map((row) => [row.loadNumber, row])),
      attentionCount: page.attentionCount,
      reasons: Object.fromEntries(
        page.data.map((row) => [row.loadNumber, row.attentionReasons])
      ),
    };
  }

  it("flags a next stop late as soon as its window ends without an arrival", async () => {
    await createDelivery(owner, "LATE", "active", {
      end: fromNow(-5 * MINUTE_MS),
      start: fromNow(-HOUR_MS),
    });

    await createDelivery(owner, "ENDS-SOON", "active", {
      end: fromNow(5 * MINUTE_MS),
    });

    await createDelivery(owner, "ARRIVED", "active", {
      arrivedAt: fromNow(-10 * MINUTE_MS),
      end: fromNow(-5 * MINUTE_MS),
    });

    const { reasons } = await attentionByLoad();

    expect(Object.keys(reasons)).toStrictEqual(["LATE"]);
    expect(reasons.LATE).toStrictEqual([{ kind: "late", minutesLate: 5 }]);
  });

  it("needs a driver only once the first pickup is within 24 hours", async () => {
    await createDelivery(owner, "PICKUP-23H", "awaiting_driver", {
      start: fromNow(23 * HOUR_MS),
    });

    await createDelivery(owner, "PICKUP-25H", "awaiting_driver", {
      start: fromNow(25 * HOUR_MS),
    });

    const offered = await createDelivery(owner, "OFFERED", "awaiting_driver", {
      start: fromNow(HOUR_MS),
    });

    await addRequest(owner, offered.id, "pending", fromNow(HOUR_MS));

    const { reasons } = await attentionByLoad();

    expect(Object.keys(reasons)).toStrictEqual(["PICKUP-23H"]);
    expect(reasons["PICKUP-23H"]?.[0]).toMatchObject({ kind: "no_driver" });
  });

  it("reports an expired or declined request instead of a missing driver", async () => {
    const expired = await createDelivery(owner, "EXPIRED", "awaiting_driver", {
      start: fromNow(HOUR_MS),
    });

    await addRequest(owner, expired.id, "pending", fromNow(-MINUTE_MS));

    const declined = await createDelivery(
      owner,
      "DECLINED",
      "awaiting_driver",
      {
        start: fromNow(HOUR_MS),
      }
    );

    await addRequest(owner, declined.id, "declined");

    const { reasons } = await attentionByLoad();

    expect(reasons.EXPIRED).toStrictEqual([{ kind: "request_expired" }]);
    expect(reasons.DECLINED).toStrictEqual([{ kind: "request_declined" }]);
  });

  it("flags tracking that has been quiet for more than 15 minutes", async () => {
    const quiet = await createDelivery(owner, "QUIET", "active");
    await trackFor(owner, quiet.id, 16 * MINUTE_MS);
    const live = await createDelivery(owner, "LIVE", "active");
    await trackFor(owner, live.id, 14 * MINUTE_MS);

    const { reasons } = await attentionByLoad();

    expect(Object.keys(reasons)).toStrictEqual(["QUIET"]);

    expect(reasons.QUIET).toStrictEqual([
      { kind: "no_location", minutesSinceLocation: 16 },
    ]);
  });

  it("combines reasons and counts each delivery once", async () => {
    const both = await createDelivery(owner, "LATE-AND-QUIET", "active", {
      end: fromNow(-20 * MINUTE_MS),
    });

    await trackFor(owner, both.id, 30 * MINUTE_MS);

    await createDelivery(owner, "CANCELLED", "cancelled", {
      end: fromNow(-20 * MINUTE_MS),
    });

    const { attentionCount, reasons } = await attentionByLoad();

    expect(attentionCount).toBe(1);

    expect(
      reasons["LATE-AND-QUIET"]?.map((reason) => reason.kind)
    ).toStrictEqual(["late", "no_location"]);
  });

  it("treats a load nobody was asked to drive yet as open", async () => {
    await createDelivery(owner, "UNASSIGNED-SOON", "draft", {
      start: fromNow(2 * HOUR_MS),
    });

    await createDelivery(owner, "UNASSIGNED-LATE", "draft", {
      end: fromNow(-30 * MINUTE_MS),
      start: fromNow(-2 * HOUR_MS),
    });

    await createDelivery(owner, "UNASSIGNED-NEXT-WEEK", "draft", {
      start: fromNow(7 * 24 * HOUR_MS),
    });

    const { reasons } = await attentionByLoad();

    expect(reasons["UNASSIGNED-SOON"]?.map(({ kind }) => kind)).toStrictEqual([
      "no_driver",
    ]);

    expect(reasons["UNASSIGNED-LATE"]?.map(({ kind }) => kind)).toStrictEqual([
      "late",
      "no_driver",
    ]);

    expect(reasons["UNASSIGNED-NEXT-WEEK"]).toBeUndefined();

    const unassigned = await list.list(
      owner.organizationId,
      LIST_VIEWER_ID,
      ALL_CUSTOMERS_SCOPE,
      { ...attentionQuery, view: "unassigned" }
    );

    expect(unassigned.total).toBe(3);
  });

  it("orders the queue by the most urgent reason, then the longest overdue", async () => {
    await createDelivery(owner, "NO-DRIVER", "awaiting_driver", {
      start: fromNow(HOUR_MS),
    });

    const quiet = await createDelivery(owner, "QUIET", "active");
    await trackFor(owner, quiet.id, 30 * MINUTE_MS);

    await createDelivery(owner, "LATE-20M", "active", {
      end: fromNow(-20 * MINUTE_MS),
    });

    await createDelivery(owner, "LATE-3H", "active", {
      end: fromNow(-3 * HOUR_MS),
    });

    const page = await list.list(
      owner.organizationId,
      LIST_VIEWER_ID,
      ALL_CUSTOMERS_SCOPE,
      { ...attentionQuery, sortBy: "urgency" }
    );

    expect(page.data.map((row) => row.loadNumber)).toStrictEqual([
      "LATE-3H",
      "LATE-20M",
      "NO-DRIVER",
      "QUIET",
    ]);
  });

  it("sets a snoozed load aside until its time passes", async () => {
    const snoozed = await createDelivery(owner, "SNOOZED", "active", {
      end: fromNow(-20 * MINUTE_MS),
    });

    const lapsed = await createDelivery(owner, "SNOOZE-OVER", "active", {
      end: fromNow(-20 * MINUTE_MS),
    });

    await db
      .update(deliveries)
      .set({ attentionSnoozedUntil: fromNow(HOUR_MS) })
      .where(eq(deliveries.id, snoozed.id));

    await db
      .update(deliveries)
      .set({ attentionSnoozedUntil: fromNow(-MINUTE_MS) })
      .where(eq(deliveries.id, lapsed.id));

    const { attentionCount, reasons, rows } = await attentionByLoad();

    expect(Object.keys(reasons)).toStrictEqual(["SNOOZE-OVER"]);
    expect(attentionCount).toBe(1);
    expect(rows.get("SNOOZE-OVER")?.attentionSnoozedUntil).toBeNull();

    const aside = await list.list(
      owner.organizationId,
      LIST_VIEWER_ID,
      ALL_CUSTOMERS_SCOPE,
      { ...attentionQuery, view: "snoozed" }
    );

    expect(aside.snoozedCount).toBe(1);
    expect(aside.data.map((row) => row.loadNumber)).toStrictEqual(["SNOOZED"]);
    // The row keeps its reason, so the board can still say why.
    expect(aside.data[0]?.attentionReasons).toMatchObject([{ kind: "late" }]);
    expect(aside.data[0]?.attentionSnoozedUntil).toBeInstanceOf(Date);
  });

  describe("needs attention within the list", () => {
    const ongoingQuery = {
      ...attentionQuery,
      pageSize: 1,
      view: "ongoing",
    } as const;

    it("counts open loads on every view and delivered ones under close-out", async () => {
      await createDelivery(owner, "LATE-1", "active", {
        end: fromNow(-20 * MINUTE_MS),
      });

      await createDelivery(owner, "LATE-2", "active", {
        end: fromNow(-40 * MINUTE_MS),
      });

      await createDelivery(owner, "ON-TRACK", "active", {
        end: fromNow(2 * HOUR_MS),
      });

      // Missing proof is paperwork on a delivered load: To close out's.
      const completed = await createDelivery(owner, "NO-PROOF", "completed");

      await db
        .update(deliveries)
        .set({ completedAt: fromNow(-HOUR_MS) })
        .where(eq(deliveries.id, completed.id));

      const page = await list.list(
        owner.organizationId,
        LIST_VIEWER_ID,
        ALL_CUSTOMERS_SCOPE,
        ongoingQuery
      );

      expect(page.data).toHaveLength(1);
      expect(page.total).toBe(3);
      expect(page.attentionCount).toBe(2);
      expect(page.closeOutCount).toBe(1);

      const closeOut = await list.list(
        owner.organizationId,
        LIST_VIEWER_ID,
        ALL_CUSTOMERS_SCOPE,
        { ...attentionQuery, view: "closeout" }
      );

      expect(closeOut.data.map((row) => row.loadNumber)).toStrictEqual([
        "NO-PROOF",
      ]);

      const { reasons } = await attentionByLoad();

      expect(Object.keys(reasons).toSorted()).toStrictEqual([
        "LATE-1",
        "LATE-2",
      ]);
    });

    it("follows the customer filter and the member's customer scope", async () => {
      await createDelivery(owner, "OWN-LATE", "active", {
        end: fromNow(-20 * MINUTE_MS),
      });

      await createDelivery(owner, "OWN-ON-TRACK", "active", {
        end: fromNow(2 * HOUR_MS),
      });

      const otherCustomer = await createIntegrationCustomer(
        owner.organizationId,
        owner.userId
      );

      await createDelivery(
        { ...owner, customerId: otherCustomer.id },
        "OTHER-LATE",
        "active",
        { end: fromNow(-20 * MINUTE_MS) }
      );

      const filtered = await list.list(
        owner.organizationId,
        LIST_VIEWER_ID,
        ALL_CUSTOMERS_SCOPE,
        { ...ongoingQuery, customerId: otherCustomer.id }
      );

      expect(filtered.total).toBe(1);
      expect(filtered.attentionCount).toBe(1);

      const scoped = await list.list(
        owner.organizationId,
        LIST_VIEWER_ID,
        await scopeToOwnCustomer(),
        ongoingQuery
      );

      expect(scoped.total).toBe(2);
      expect(scoped.attentionCount).toBe(1);
    });

    /** Puts the owner on a team that sees only their first customer. */
    async function scopeToOwnCustomer(): Promise<CustomerScope> {
      const [team] = await db
        .insert(teams)
        .values({
          createdBy: owner.userId,
          name: "Own desk",
          organizationId: owner.organizationId,
        })
        .returning({ id: teams.id });

      if (!team) {
        throw new Error("Team fixture was not created");
      }

      await db.insert(teamCustomers).values({
        customerId: owner.customerId,
        organizationId: owner.organizationId,
        teamId: team.id,
      });

      await db.insert(members).values({
        organizationId: owner.organizationId,
        role: "broker",
        userId: owner.userId,
      });

      await db.insert(teamMembers).values({
        organizationId: owner.organizationId,
        teamId: team.id,
        userId: owner.userId,
      });

      return {
        kind: "teams",
        organizationId: owner.organizationId,
        userId: owner.userId,
      };
    }
  });

  describe("running late", () => {
    /** An open delivery whose window ends in an hour, routed 2 minutes ago. */
    async function trackedWithEta(
      loadNumber: string,
      drivingMinutes: number | null,
      route: Partial<StoredRoute> = {},
      stop: { start?: Date; end?: Date; arrivedAt?: Date } = {}
    ) {
      const delivery = await createDelivery(owner, loadNumber, "active", {
        end: fromNow(HOUR_MS),
        ...stop,
      });

      await trackFor(owner, delivery.id, 2 * MINUTE_MS, {
        drivingMinutes,
        pointAgoMs: 2 * MINUTE_MS,
        stopId: delivery.stopId,
        ...route,
      });

      return delivery;
    }

    it("flags a projected arrival past the window end plus the 10 minute grace", async () => {
      // ETA is 73 and 69 minutes out against an end 60 minutes out.
      await trackedWithEta("LATE-13", 75);
      await trackedWithEta("LATE-9", 71);

      const { attentionCount, reasons } = await attentionByLoad();

      expect(attentionCount).toBe(1);
      expect(Object.keys(reasons)).toStrictEqual(["LATE-13"]);

      expect(reasons["LATE-13"]).toStrictEqual([
        { kind: "running_late", minutesLate: 13 },
      ]);
    });

    it("leaves a window that has passed to late and an arrived stop to neither", async () => {
      await trackedWithEta("PASSED", 75, {}, { end: fromNow(-5 * MINUTE_MS) });

      await trackedWithEta(
        "ARRIVED",
        75,
        {},
        { arrivedAt: fromNow(-MINUTE_MS) }
      );

      const { reasons } = await attentionByLoad();

      expect(Object.keys(reasons)).toStrictEqual(["PASSED"]);
      expect(reasons.PASSED).toStrictEqual([{ kind: "late", minutesLate: 5 }]);
    });

    it("ignores a route that is stale or describes another stop", async () => {
      await trackedWithEta("OLD-POINT", 75, {
        pointAgoMs: 16 * MINUTE_MS,
      });

      await trackedWithEta("OTHER-STOP", 75, {
        stopId: randomUUID(),
      });

      const { attentionCount } = await attentionByLoad();

      expect(attentionCount).toBe(0);
    });

    it("exposes the ETA against the window only while it is known", async () => {
      await trackedWithEta("KNOWN", 75);

      await trackedWithEta("STALE", 75, {
        pointAgoMs: 16 * MINUTE_MS,
      });

      const { rows } = await attentionByLoad();

      const page = await list.list(
        owner.organizationId,
        LIST_VIEWER_ID,
        ALL_CUSTOMERS_SCOPE,
        {
          ...attentionQuery,
          view: "ongoing",
        }
      );

      const byLoad = new Map(page.data.map((row) => [row.loadNumber, row]));

      expect(byLoad.get("KNOWN")?.tracking?.eta).toMatchObject({
        minutesFromWindow: 13,
      });

      expect(byLoad.get("STALE")?.tracking?.eta).toBeNull();
      expect(rows.has("STALE")).toBe(false);
    });

    it("never projects an arrival in the past beside a window that has passed", async () => {
      // Routed 14 minutes ago with a 4 minute drive: unclamped, the ETA would
      // be 10 minutes ago, inside a window that ended 5 minutes ago.
      await trackedWithEta(
        "OVERDUE",
        4,
        { pointAgoMs: 14 * MINUTE_MS },
        { end: fromNow(-5 * MINUTE_MS), start: fromNow(-HOUR_MS) }
      );

      const queriedAt = Date.now();

      const page = await list.list(
        owner.organizationId,
        LIST_VIEWER_ID,
        ALL_CUSTOMERS_SCOPE,
        attentionQuery
      );

      const eta = page.data[0]?.tracking?.eta;

      expect(eta?.at.getTime()).toBeGreaterThanOrEqual(queriedAt - 1000);
      expect(eta?.minutesFromWindow).toBe(5);

      expect(page.data[0]?.attentionReasons).toStrictEqual([
        { kind: "late", minutesLate: 5 },
      ]);
    });

    it("shows no ETA for a stop the driver has arrived at but not left", async () => {
      await trackedWithEta(
        "ON-SITE",
        75,
        {},
        { arrivedAt: fromNow(-MINUTE_MS) }
      );

      const page = await list.list(
        owner.organizationId,
        LIST_VIEWER_ID,
        ALL_CUSTOMERS_SCOPE,
        {
          ...attentionQuery,
          view: "ongoing",
        }
      );

      expect(page.data[0]?.tracking?.eta).toBeNull();
    });

    it("shows distance and ETA only for the next stop at the place it was routed to", async () => {
      await trackedWithEta("CURRENT", 20);
      await trackedWithEta("OTHER-STOP", 20, { stopId: randomUUID() });

      await trackedWithEta("MOVED", 20, {
        stopLocation: { latitude: 40.7, longitude: -74 },
      });

      const page = await list.list(
        owner.organizationId,
        LIST_VIEWER_ID,
        ALL_CUSTOMERS_SCOPE,
        {
          ...attentionQuery,
          view: "ongoing",
        }
      );

      const tracking = Object.fromEntries(
        page.data.map((row) => [
          row.loadNumber,
          {
            eta: row.tracking?.eta !== null,
            remainingDistanceMeters: row.tracking?.remainingDistanceMeters,
          },
        ])
      );

      expect(tracking).toStrictEqual({
        CURRENT: { eta: true, remainingDistanceMeters: 20_000 },
        MOVED: { eta: false, remainingDistanceMeters: null },
        "OTHER-STOP": { eta: false, remainingDistanceMeters: null },
      });
    });

    it("hints that progress may be stale without a route, only while its point is recent", async () => {
      await trackedWithEta("NO-ROUTE", null, { unmarkedVisit: true });

      await trackedWithEta("OLD-CHECK", null, {
        pointAgoMs: 16 * MINUTE_MS,
        unmarkedVisit: true,
      });

      const page = await list.list(
        owner.organizationId,
        LIST_VIEWER_ID,
        ALL_CUSTOMERS_SCOPE,
        {
          ...attentionQuery,
          view: "ongoing",
        }
      );

      const byLoad = new Map(page.data.map((row) => [row.loadNumber, row]));

      expect(byLoad.get("NO-ROUTE")?.tracking).toMatchObject({
        eta: null,
        progressMayBeStale: true,
      });

      expect(byLoad.get("OLD-CHECK")?.tracking?.progressMayBeStale).toBe(false);
    });

    it("hints that progress may be stale only for the current next stop without an arrival", async () => {
      await trackedWithEta("MISSED-TAP", 20, {
        unmarkedVisit: true,
      });

      await trackedWithEta("NORMAL", 20);

      const page = await list.list(
        owner.organizationId,
        LIST_VIEWER_ID,
        ALL_CUSTOMERS_SCOPE,
        {
          ...attentionQuery,
          view: "ongoing",
        }
      );

      const byLoad = new Map(page.data.map((row) => [row.loadNumber, row]));

      expect(byLoad.get("MISSED-TAP")?.tracking?.progressMayBeStale).toBe(true);
      expect(byLoad.get("NORMAL")?.tracking?.progressMayBeStale).toBe(false);
    });
  });
});
