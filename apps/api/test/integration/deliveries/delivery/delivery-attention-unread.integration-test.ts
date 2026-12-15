import { randomUUID } from "node:crypto";

import type { TestingModule } from "@nestjs/testing";
import { eq } from "drizzle-orm";

import {
  deliveries,
  deliveryMessageReads,
  deliveryMessages,
  users,
} from "@/core/database/schemas";
import { DeliveryListRowsRepository } from "@/deliveries/delivery/delivery-list-rows.repository";
import { DeliveryListRepository } from "@/deliveries/delivery/delivery-list.repository";
import { ALL_CUSTOMERS_SCOPE } from "@/teams/customer-scope/customer-scope";

import { db } from "../../../helpers/test-database";
import {
  createRepositoryTestModule,
  resetIntegrationDatabase,
} from "../../helpers/database-harness";
import { createTrackingAssignment } from "../tracking/tracking.fixtures";

type Assignment = Awaited<ReturnType<typeof createTrackingAssignment>>;

const attentionQuery = {
  page: 1,
  pageSize: 50,
  sort: "desc",
  sortBy: "updatedAt",
  view: "attention",
} as const;

const at = (minute: number) =>
  new Date(`2026-11-12T10:${String(minute).padStart(2, "0")}:00Z`);

async function createUser(name: string) {
  const [user] = await db
    .insert(users)
    .values({ name, email: `${randomUUID()}@attention-unread.test` })
    .returning({ id: users.id });

  if (!user) {
    throw new Error("User fixture was not created");
  }

  return user.id;
}

async function insertMessage(
  thread: Assignment,
  sender: { id: string; role: "broker" | "driver" },
  createdAt: Date
) {
  const [message] = await db
    .insert(deliveryMessages)
    .values({
      organizationId: thread.organizationId,
      deliveryId: thread.deliveryId,
      senderId: sender.id,
      senderRole: sender.role,
      body: "hello",
      createdAt,
    })
    .returning({ id: deliveryMessages.id });

  if (!message) {
    throw new Error("Message fixture was not created");
  }

  return message.id;
}

async function markRead(thread: Assignment, userId: string, messageId: string) {
  await db.insert(deliveryMessageReads).values({
    organizationId: thread.organizationId,
    deliveryId: thread.deliveryId,
    userId,
    role: "broker",
    lastReadMessageId: messageId,
  });
}

describe("needs attention: unread driver messages (integration)", () => {
  let moduleRef: TestingModule;
  let list: DeliveryListRepository;

  beforeAll(async () => {
    moduleRef = await createRepositoryTestModule([
      DeliveryListRepository,
      DeliveryListRowsRepository,
    ]);

    list = moduleRef.get(DeliveryListRepository);
  });

  beforeEach(async () => {
    await resetIntegrationDatabase();
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  async function unreadFlagged(thread: Assignment, viewerId: string) {
    const page = await list.list(
      thread.organizationId,
      viewerId,
      ALL_CUSTOMERS_SCOPE,
      attentionQuery
    );

    const row = page.data.find(({ id }) => id === thread.deliveryId);

    return {
      count: page.attentionCount,
      flagged:
        row?.attentionReasons.some(({ kind }) => kind === "unread_messages") ??
        false,
    };
  }

  it("flags driver messages per reader until that reader's marker passes them", async () => {
    const driverId = await createUser("Driver");
    const thread = await createTrackingAssignment(driverId);
    const readerId = await createUser("Reader");
    const colleagueId = await createUser("Colleague");
    const driver = { id: driverId, role: "driver" as const };

    const first = await insertMessage(thread, driver, at(1));
    const second = await insertMessage(thread, driver, at(2));
    // The reader's own replies never make the thread unread.
    await insertMessage(thread, { id: readerId, role: "broker" }, at(3));

    await markRead(thread, readerId, first);

    expect(await unreadFlagged(thread, readerId)).toStrictEqual({
      count: 1,
      flagged: true,
    });

    await db
      .update(deliveryMessageReads)
      .set({ lastReadMessageId: second })
      .where(eq(deliveryMessageReads.userId, readerId));

    expect(await unreadFlagged(thread, readerId)).toStrictEqual({
      count: 0,
      flagged: false,
    });

    expect(await unreadFlagged(thread, colleagueId)).toStrictEqual({
      count: 1,
      flagged: true,
    });
  });

  it("leaves closed deliveries out, like the unread badges", async () => {
    const driverId = await createUser("Driver");
    const thread = await createTrackingAssignment(driverId);
    const readerId = await createUser("Reader");

    await insertMessage(thread, { id: driverId, role: "driver" }, at(1));

    await db
      .update(deliveries)
      .set({ status: "completed", completedAt: new Date() })
      .where(eq(deliveries.id, thread.deliveryId));

    expect(await unreadFlagged(thread, readerId)).toStrictEqual({
      count: 0,
      flagged: false,
    });
  });
});
