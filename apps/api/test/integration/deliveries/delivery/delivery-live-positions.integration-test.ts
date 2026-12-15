import { randomUUID } from "node:crypto";

import type { TestingModule } from "@nestjs/testing";

import type { Delivery } from "@/core/database/schemas";
import {
  deliveries,
  deliveryTrackingPoints,
  deliveryTrackingSessions,
  driverRequests,
  users,
} from "@/core/database/schemas";
import { DeliveryListRowsRepository } from "@/deliveries/delivery/delivery-list-rows.repository";
import { DeliveryListRepository } from "@/deliveries/delivery/delivery-list.repository";
import { DeliveryLivePositionsRepository } from "@/deliveries/delivery/delivery-live-positions.repository";
import { ALL_CUSTOMERS_SCOPE } from "@/teams/customer-scope/customer-scope";

import { db } from "../../../helpers/test-database";
import {
  createIntegrationDeliveryOrganization,
  createRepositoryTestModule,
  resetIntegrationDatabase,
} from "../../helpers/database-harness";

/** A list reader with no chat read markers. */
const LIST_VIEWER_ID = randomUUID();

const MINUTE_MS = 60_000;

type Owner = Awaited<ReturnType<typeof createIntegrationDeliveryOrganization>>;

const ago = (ms: number) => new Date(Date.now() - ms);

async function createDelivery(
  owner: Owner,
  loadNumber: string,
  status: Delivery["status"] = "active"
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

  return delivery;
}

/**
 * A tracking session for the delivery with points `minutesAgo` old, each at
 * a latitude equal to its age so the test can tell which one was returned.
 */
async function recordSession(
  owner: Owner,
  deliveryId: string,
  minutesAgo: number[],
  { ended = false } = {}
) {
  const id = randomUUID();

  const [driver] = await db
    .insert(users)
    .values({ email: `${id}@positions.test`, name: "Driver" })
    .returning({ id: users.id });

  if (!driver) {
    throw new Error("Driver fixture was not created");
  }

  // One request per delivery may be active, so an ended session's is revoked.
  const [request] = await db
    .insert(driverRequests)
    .values({
      acceptedAt: new Date(),
      acceptedBy: driver.id,
      deliveryId,
      email: `${id}@positions.test`,
      matchedUserId: driver.id,
      revokedAt: ended ? new Date() : null,
      revokedBy: ended ? owner.userId : null,
      senderId: owner.userId,
      sentAt: ago(120 * MINUTE_MS),
      state: ended ? "revoked" : "accepted",
    })
    .returning();

  if (!request) {
    throw new Error("Request fixture was not created");
  }

  const startedAt = ago(90 * MINUTE_MS);

  await db.insert(deliveryTrackingSessions).values({
    clientStartedAt: startedAt,
    deliveryId,
    driverId: driver.id,
    endReason: ended ? "driver_stop" : null,
    endedAt: ended ? new Date() : null,
    id,
    installationId: randomUUID(),
    organizationId: owner.organizationId,
    requestId: request.id,
    serverStartedAt: startedAt,
  });

  if (minutesAgo.length === 0) {
    return;
  }

  await db.insert(deliveryTrackingPoints).values(
    minutesAgo.map((minutes, index) => ({
      accuracy: 5,
      capturedAt: ago(minutes * MINUTE_MS),
      clientCapturedAt: ago(minutes * MINUTE_MS),
      latitude: minutes,
      longitude: -86,
      sequence: index + 1,
      sessionId: id,
    }))
  );
}

describe("live positions (integration)", () => {
  let moduleRef: TestingModule;
  let positions: DeliveryLivePositionsRepository;
  let owner: Owner;

  beforeAll(async () => {
    moduleRef = await createRepositoryTestModule([
      DeliveryListRepository,
      DeliveryListRowsRepository,
      DeliveryLivePositionsRepository,
    ]);

    positions = moduleRef.get(DeliveryLivePositionsRepository);
  });

  beforeEach(async () => {
    await resetIntegrationDatabase();
    owner = await createIntegrationDeliveryOrganization();
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  it("returns each tracked delivery's latest point from its open session", async () => {
    const tracked = await createDelivery(owner, "TRACKED");
    // Inserted out of order: the latest capture wins, not the last insert.
    await recordSession(owner, tracked.id, [30, 3, 12]);

    const handedOver = await createDelivery(owner, "HANDED-OVER");
    await recordSession(owner, handedOver.id, [1], { ended: true });
    await recordSession(owner, handedOver.id, [20]);

    const found = await positions.findLatest(
      owner.organizationId,
      LIST_VIEWER_ID,
      ALL_CUSTOMERS_SCOPE,
      {}
    );

    expect(
      found.map(({ loadNumber, latitude }) => ({ latitude, loadNumber }))
    ).toStrictEqual([
      { latitude: 3, loadNumber: "TRACKED" },
      { latitude: 20, loadNumber: "HANDED-OVER" },
    ]);
  });

  it("skips deliveries that are not active or have nothing to show", async () => {
    const completed = await createDelivery(owner, "COMPLETED", "completed");
    await recordSession(owner, completed.id, [2]);

    const ended = await createDelivery(owner, "ENDED");
    await recordSession(owner, ended.id, [2], { ended: true });

    const silent = await createDelivery(owner, "SILENT");
    await recordSession(owner, silent.id, []);

    await expect(
      positions.findLatest(
        owner.organizationId,
        LIST_VIEWER_ID,
        ALL_CUSTOMERS_SCOPE,
        {}
      )
    ).resolves.toEqual([]);
  });

  it("follows the list's filters and stays inside the tenant", async () => {
    const mine = await createDelivery(owner, "MINE-1042");
    await recordSession(owner, mine.id, [5]);
    const otherMine = await createDelivery(owner, "MINE-2001");
    await recordSession(owner, otherMine.id, [6]);

    const stranger = await createIntegrationDeliveryOrganization();
    const theirs = await createDelivery(stranger, "THEIRS-1042");
    await recordSession(stranger, theirs.id, [1]);

    const found = await positions.findLatest(
      owner.organizationId,
      LIST_VIEWER_ID,
      ALL_CUSTOMERS_SCOPE,
      {
        search: "1042",
      }
    );

    expect(found.map((position) => position.loadNumber)).toStrictEqual([
      "MINE-1042",
    ]);
  });
});
