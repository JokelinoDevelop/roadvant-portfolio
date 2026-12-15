import { randomUUID } from "node:crypto";

import { OutboxInbox } from "@nestjs/outbox";
import type { OutboxHandlerContext, OutboxMessage } from "@nestjs/outbox";
import { Test } from "@nestjs/testing";
import type { TestingModule } from "@nestjs/testing";
import { and, eq, sql } from "drizzle-orm";

import { CoreClsModule } from "@/core/cls/cls.module";
import {
  deliveryStops,
  driverRequests,
  notificationDeliveries,
  notifications,
  users,
} from "@/core/database/schemas";
import { OUTBOX_CONSUMERS, OUTBOX_TOPICS } from "@/core/outbox/outbox-topics";
import { CoreOutboxModule } from "@/core/outbox/outbox.module";
import { CoreQueueModule } from "@/core/queue/queue.module";
import { DeliveryEventContextRepository } from "@/notifications/delivery-events/delivery-event-context.repository";
import { DeliveryEventNotifications } from "@/notifications/delivery-events/delivery-event-notifications.service";
import { DeliveryEventsOutboxHandler } from "@/notifications/delivery-events/delivery-events.outbox-handler";
import { NotificationRecipientsRepository } from "@/notifications/notification-recipients.repository";
import { NotificationWriterRepository } from "@/notifications/notification-writer.repository";
import { NotificationWriter } from "@/notifications/notification-writer.service";

import { db } from "../../helpers/test-database";
import { resetIntegrationDatabase } from "../helpers/database-harness";
import { createNotificationOrganization } from "./notification.fixtures";

function notificationsOf(deliveryId: string) {
  return db
    .select({
      recipientUserId: notifications.recipientUserId,
      kind: notifications.kind,
      payload: notifications.payload,
    })
    .from(notifications)
    .where(eq(notifications.deliveryId, deliveryId));
}

async function inboxHas(messageId: string) {
  const rows = await db.execute(
    sql`select 1 from nest_outbox.inbox where consumer = ${OUTBOX_CONSUMERS.deliveryNotifications} and message_id = ${messageId}`
  );

  return rows.rows.length > 0;
}

describe("delivery event notifications (integration)", () => {
  let moduleRef: TestingModule;
  let handler: DeliveryEventsOutboxHandler;
  let inbox: OutboxInbox;

  /** What the relay passes a handler: the stored message and its inbox hook. */
  function contextFor(
    message: Pick<OutboxMessage, "id" | "topic" | "payload">
  ): OutboxHandlerContext {
    return {
      message: {
        ...message,
        headers: {},
        key: null,
        createdAt: Date.now(),
        availableAt: Date.now(),
        attempts: 0,
        lastError: null,
      },
      consumer: OUTBOX_CONSUMERS.deliveryNotifications,
      attempt: 1,
      signal: new AbortController().signal,
      processInTransaction: (tx, work) =>
        inbox.processInTransaction(
          tx,
          OUTBOX_CONSUMERS.deliveryNotifications,
          message.id,
          work
        ),
    };
  }

  /** Delivers one stored fact to the handler, as the relay would. */
  function deliver(message: Pick<OutboxMessage, "id" | "topic" | "payload">) {
    return handler.handle(message.payload, contextFor(message));
  }

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [CoreClsModule, CoreQueueModule, CoreOutboxModule],
      providers: [
        NotificationRecipientsRepository,
        NotificationWriterRepository,
        NotificationWriter,
        DeliveryEventContextRepository,
        DeliveryEventNotifications,
        DeliveryEventsOutboxHandler,
      ],
    }).compile();

    // Creates the store's schema (outside production) for the inbox.
    await moduleRef.init();

    handler = moduleRef.get(DeliveryEventsOutboxHandler);
    inbox = moduleRef.get(OutboxInbox);
  });

  beforeEach(async () => {
    await resetIntegrationDatabase();
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  it("tells every member but the actor that the delivery was completed, once however often the fact arrives", async () => {
    const { delivery, ownerId, memberId } =
      await createNotificationOrganization();

    const message = {
      id: randomUUID(),
      topic: OUTBOX_TOPICS.deliveryCompleted,
      payload: { version: 1, deliveryId: delivery.id, actorId: ownerId },
    };

    await deliver(message);
    // A redelivery after a crash or a lost lease.
    await deliver(message);

    expect(await notificationsOf(delivery.id)).toEqual([
      {
        recipientUserId: memberId,
        kind: "delivery_completed",
        payload: { loadNumber: delivery.loadNumber },
      },
    ]);

    expect(await inboxHas(message.id)).toBe(true);
  });

  it("rolls the inbox record back with the notifications, so a failed attempt is retried", async () => {
    const { delivery, ownerId, memberId } =
      await createNotificationOrganization();

    const message = {
      id: randomUUID(),
      topic: OUTBOX_TOPICS.deliveryCompleted,
      payload: { version: 1, deliveryId: delivery.id, actorId: ownerId },
    };

    const write = vi
      .spyOn(moduleRef.get(NotificationWriterRepository), "insertDeliveries")
      .mockRejectedValueOnce(new Error("database went away"));

    try {
      await expect(deliver(message)).rejects.toThrow("database went away");

      expect(await notificationsOf(delivery.id)).toEqual([]);
      expect(await inboxHas(message.id)).toBe(false);

      await deliver(message);
    } finally {
      write.mockRestore();
    }

    expect(
      await db
        .select({ id: notifications.id })
        .from(notifications)
        .where(
          and(
            eq(notifications.deliveryId, delivery.id),
            eq(notifications.recipientUserId, memberId)
          )
        )
    ).toHaveLength(1);
  });

  it("labels a stop fact with the stop as it is now and leaves the driver who caused it out", async () => {
    const { delivery, ownerId, memberId } =
      await createNotificationOrganization();

    const [stop] = await db
      .insert(deliveryStops)
      .values({
        deliveryId: delivery.id,
        position: 1,
        type: "dropoff",
        timeZone: "UTC",
      })
      .returning({ id: deliveryStops.id });

    await deliver({
      id: randomUUID(),
      topic: OUTBOX_TOPICS.proofUploaded,
      payload: {
        version: 1,
        deliveryId: delivery.id,
        stopId: stop?.id,
        actorId: memberId,
      },
    });

    // An unnamed stop is labelled by its position, as everywhere else.
    expect(await notificationsOf(delivery.id)).toEqual([
      {
        recipientUserId: ownerId,
        kind: "proof_uploaded",
        payload: {
          loadNumber: delivery.loadNumber,
          stopId: stop?.id,
          stopLabel: "Stop 2",
        },
      },
    ]);
  });

  it("notifies the request's driver and records the push to send after commit", async () => {
    const { delivery, ownerId } = await createNotificationOrganization();

    const [driver] = await db
      .insert(users)
      .values({ name: "Driver Dan", email: `${randomUUID()}@drivers.test` })
      .returning({ id: users.id, email: users.email });

    const [sent] = await db
      .insert(driverRequests)
      .values({
        deliveryId: delivery.id,
        email: driver?.email ?? "",
        matchedUserId: driver?.id,
        senderId: ownerId,
      })
      .returning({ id: driverRequests.id });

    await deliver({
      id: randomUUID(),
      topic: OUTBOX_TOPICS.driverRequestSent,
      payload: {
        version: 1,
        deliveryId: delivery.id,
        requestId: sent?.id,
        actorId: ownerId,
      },
    });

    const [notified] = await db
      .select({
        recipientUserId: notifications.recipientUserId,
        kind: notifications.kind,
        push: notificationDeliveries.status,
      })
      .from(notifications)
      .innerJoin(
        notificationDeliveries,
        eq(notificationDeliveries.notificationId, notifications.id)
      )
      .where(eq(notifications.deliveryId, delivery.id));

    expect(notified).toEqual({
      recipientUserId: driver?.id,
      kind: "driver_request_received",
      // PUSH_NOTIFICATIONS_ENABLED is off in tests.
      push: "skipped",
    });

    const pushesPending = await db.execute(
      sql`select 1 from nest_outbox.messages where topic = ${OUTBOX_TOPICS.deliveryPushesPending} and key = ${delivery.id}`
    );

    expect(pushesPending.rows).toHaveLength(1);
  });

  it("writes nothing for a delivery that no longer exists", async () => {
    const deliveryId = randomUUID();

    await deliver({
      id: randomUUID(),
      topic: OUTBOX_TOPICS.deliveryCompleted,
      payload: { version: 1, deliveryId, actorId: null },
    });

    expect(await notificationsOf(deliveryId)).toEqual([]);
  });

  it("rejects a payload that does not match the topic's schema", async () => {
    await expect(
      deliver({
        id: randomUUID(),
        topic: OUTBOX_TOPICS.deliveryCompleted,
        payload: { version: 1, deliveryId: "not-a-uuid", actorId: null },
      })
    ).rejects.toThrow();
  });
});
