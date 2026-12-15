import { randomUUID } from "node:crypto";

import type { TestingModule } from "@nestjs/testing";
import { eq } from "drizzle-orm";

import {
  deliveries,
  deliveryMessages,
  driverRequests,
  organizations,
  users,
} from "@/core/database/schemas";
import { DeliveryMessagesRepository } from "@/deliveries/messages/delivery-messages.repository";
import { ALL_CUSTOMERS_SCOPE } from "@/teams/customer-scope/customer-scope";

import { db } from "../../../helpers/test-database";
import {
  createRepositoryTestModule,
  resetIntegrationDatabase,
} from "../../helpers/database-harness";
import { createTrackingAssignment } from "../tracking/tracking.fixtures";

type Assignment = Awaited<ReturnType<typeof createTrackingAssignment>>;

async function createUser(name: string) {
  const [user] = await db
    .insert(users)
    .values({ name, email: `${randomUUID()}@messages.test` })
    .returning({ id: users.id });

  if (!user) {
    throw new Error("User fixture was not created");
  }

  return user.id;
}

/** A delivery with a broker user and a separate driver holding its accepted request. */
async function createThread() {
  const driverId = await createUser("Driver Dan");
  const assignment = await createTrackingAssignment(driverId);

  const [delivery] = await db
    .select({ createdBy: deliveries.createdBy })
    .from(deliveries)
    .where(eq(deliveries.id, assignment.deliveryId));

  if (!delivery) {
    throw new Error("Delivery fixture missing");
  }

  return { ...assignment, brokerId: delivery.createdBy };
}

async function insertMessage(
  thread: Assignment,
  sender: { id: string; role: "broker" | "driver" },
  createdAt: Date,
  body = "hello"
) {
  const [message] = await db
    .insert(deliveryMessages)
    .values({
      organizationId: thread.organizationId,
      deliveryId: thread.deliveryId,
      senderId: sender.id,
      senderRole: sender.role,
      body,
      createdAt,
    })
    .returning({
      id: deliveryMessages.id,
      createdAt: deliveryMessages.createdAt,
    });

  if (!message) {
    throw new Error("Message fixture was not created");
  }

  return message;
}

const at = (minute: number) =>
  new Date(`2026-11-12T10:${String(minute).padStart(2, "0")}:00Z`);

describe("delivery messages (integration)", () => {
  let moduleRef: TestingModule;
  let repository: DeliveryMessagesRepository;

  beforeAll(async () => {
    moduleRef = await createRepositoryTestModule([DeliveryMessagesRepository]);
    repository = moduleRef.get(DeliveryMessagesRepository);
  });

  beforeEach(async () => {
    await resetIntegrationDatabase();
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  it("pages newest first without skipping or repeating messages that share a timestamp", async () => {
    const thread = await createThread();
    const driver = { id: thread.driverId, role: "driver" as const };
    const inserted: { id: string }[] = [];

    for (const minute of [1, 2, 2, 2, 3]) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- Insert in a known order.
      inserted.push(await insertMessage(thread, driver, at(minute)));
    }

    const seen: string[] = [];
    let beforeId: string | undefined;

    for (let page = 0; page < 3; page += 1) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- Each page continues from the previous one.
      const rows = await repository.listPage(thread, { beforeId, limit: 2 });
      seen.push(...rows.map((row) => row.id));
      beforeId = rows.at(-1)?.id;
    }

    expect(seen).toHaveLength(5);
    expect(new Set(seen)).toEqual(new Set(inserted.map(({ id }) => id)));

    const newest = await repository.listPage(thread, { limit: 1 });

    expect(newest[0]?.sender).toEqual({
      id: thread.driverId,
      name: "Driver Dan",
    });
  });

  it("counts only the other side's messages after each reader's own marker", async () => {
    const thread = await createThread();
    const broker = { id: thread.brokerId, role: "broker" as const };
    const driver = { id: thread.driverId, role: "driver" as const };
    const colleagueId = await createUser("Colleague");

    const firstFromDriver = await insertMessage(thread, driver, at(1));
    await insertMessage(thread, broker, at(2));
    await insertMessage(thread, driver, at(3));
    await insertMessage(thread, broker, at(4));

    await repository.advanceReadMarker(
      thread,
      { userId: thread.brokerId, role: "broker" },
      firstFromDriver.id
    );

    // The broker has read up to the first driver message; the colleague has no marker.
    expect(
      await repository.countBrokerUnread(
        thread.organizationId,
        thread.brokerId,
        ALL_CUSTOMERS_SCOPE
      )
    ).toEqual([{ deliveryId: thread.deliveryId, unreadCount: 1 }]);

    expect(
      await repository.countBrokerUnread(
        thread.organizationId,
        colleagueId,
        ALL_CUSTOMERS_SCOPE
      )
    ).toEqual([{ deliveryId: thread.deliveryId, unreadCount: 2 }]);

    expect(await repository.countDriverUnread(thread.driverId)).toEqual([
      {
        requestId: thread.requestId,
        deliveryId: thread.deliveryId,
        unreadCount: 2,
      },
    ]);
  });

  it("never moves a read marker backwards", async () => {
    const thread = await createThread();
    const driver = { id: thread.driverId, role: "driver" as const };
    const reader = { userId: thread.brokerId, role: "broker" as const };
    const older = await insertMessage(thread, driver, at(1));
    const newer = await insertMessage(thread, driver, at(2));

    await repository.advanceReadMarker(thread, reader, newer.id);
    await repository.advanceReadMarker(thread, reader, older.id);

    expect(
      await repository.countBrokerUnread(
        thread.organizationId,
        thread.brokerId,
        ALL_CUSTOMERS_SCOPE
      )
    ).toEqual([]);
  });

  it("keeps other organizations' threads and closed deliveries out of unread counts", async () => {
    const thread = await createThread();
    const foreign = await createThread();
    const driver = { id: thread.driverId, role: "driver" as const };

    const message = await insertMessage(thread, driver, at(1));

    await insertMessage(
      foreign,
      { id: foreign.driverId, role: "driver" },
      at(1)
    );

    expect(
      await repository.countBrokerUnread(
        thread.organizationId,
        thread.brokerId,
        ALL_CUSTOMERS_SCOPE
      )
    ).toEqual([{ deliveryId: thread.deliveryId, unreadCount: 1 }]);

    expect(
      await repository.findBrokerThread(
        foreign.organizationId,
        thread.deliveryId,
        {
          lock: false,
        }
      )
    ).toBeUndefined();

    expect(await repository.findMessage(foreign, message.id)).toBeUndefined();

    await db
      .update(deliveries)
      .set({ status: "completed" })
      .where(eq(deliveries.id, thread.deliveryId));

    expect(
      await repository.countBrokerUnread(
        thread.organizationId,
        thread.brokerId,
        ALL_CUSTOMERS_SCOPE
      )
    ).toEqual([]);
  });

  it("drops a released driver's assignment from their unread counts", async () => {
    const thread = await createThread();
    await insertMessage(thread, { id: thread.brokerId, role: "broker" }, at(1));

    await db
      .update(driverRequests)
      .set({ state: "revoked" })
      .where(eq(driverRequests.id, thread.requestId));

    expect(await repository.countDriverUnread(thread.driverId)).toEqual([]);
  });

  it("names the load, the broker's organization and only the current driver in the thread context", async () => {
    const thread = await createThread();

    const [organization] = await db
      .select({ name: organizations.name })
      .from(organizations)
      .where(eq(organizations.id, thread.organizationId));

    const [delivery] = await db
      .select({ loadNumber: deliveries.loadNumber })
      .from(deliveries)
      .where(eq(deliveries.id, thread.deliveryId));

    expect(await repository.findThreadContext(thread)).toStrictEqual({
      loadNumber: delivery?.loadNumber,
      organizationName: organization?.name,
      driverName: "Driver Dan",
    });

    await db
      .update(driverRequests)
      .set({ state: "revoked" })
      .where(eq(driverRequests.id, thread.requestId));

    expect(await repository.findThreadContext(thread)).toMatchObject({
      driverName: null,
    });
  });

  it("marks the viewer's newest message the counterpart has read as seen", async () => {
    const thread = await createThread();
    const broker = { id: thread.brokerId, role: "broker" as const };
    const driver = { id: thread.driverId, role: "driver" as const };
    const formerDriverId = await createUser("Former driver");

    const first = await insertMessage(thread, broker, at(1));
    const driverReply = await insertMessage(thread, driver, at(2));
    await insertMessage(thread, broker, at(3));

    const currentDriver = { role: "driver" as const, userId: thread.driverId };

    expect(
      await repository.findSeenMessageId(thread, thread.brokerId, currentDriver)
    ).toBeNull();

    // A former driver's marker does not count as the current driver reading.
    await repository.advanceReadMarker(
      thread,
      { userId: formerDriverId, role: "driver" },
      driverReply.id
    );

    expect(
      await repository.findSeenMessageId(thread, thread.brokerId, currentDriver)
    ).toBeNull();

    await repository.advanceReadMarker(
      thread,
      { userId: thread.driverId, role: "driver" },
      driverReply.id
    );

    expect(
      await repository.findSeenMessageId(thread, thread.brokerId, currentDriver)
    ).toBe(first.id);

    expect(
      await repository.findSeenMessageId(thread, thread.brokerId, {
        role: "driver",
        userId: null,
      })
    ).toBeNull();
  });
});
