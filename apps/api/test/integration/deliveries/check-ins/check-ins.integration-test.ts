import { randomUUID } from "node:crypto";

import type { TestingModule } from "@nestjs/testing";
import type { NotificationKind } from "@roadvant/shared/notifications";
import { and, eq } from "drizzle-orm";

import {
  deliveries,
  deliveryActivityEvents,
  deliveryCheckIns,
  deliveryMessages,
  driverRequests,
  notificationDeliveries,
  notifications,
  users,
} from "@/core/database/schemas";
import { OrganizationLockRepository } from "@/core/organization-lock/organization-lock.repository";
import { OrganizationLockService } from "@/core/organization-lock/organization-lock.service";
import { ActivityWriterRepository } from "@/deliveries/activity/activity-writer.repository";
import { DeliveryCheckInsRepository } from "@/deliveries/check-ins/delivery-check-ins.repository";
import { DeliveryCheckInsService } from "@/deliveries/check-ins/delivery-check-ins.service";
import { DriverCheckInsService } from "@/deliveries/check-ins/driver-check-ins.service";
import type { AnswerCheckIn } from "@/deliveries/check-ins/dto/check-in.dto";
import { DeliveryLocksRepository } from "@/deliveries/delivery/delivery-locks.repository";
import { DeliveryTransactionsService } from "@/deliveries/delivery/delivery-transactions.service";
import { DeliveryMessagesRepository } from "@/deliveries/messages/delivery-messages.repository";
import { DeliveryMessagesService } from "@/deliveries/messages/delivery-messages.service";
import { TrackingCommandsRepository } from "@/deliveries/tracking/tracking-commands.repository";
import { TrackingCommandsService } from "@/deliveries/tracking/tracking-commands.service";
import { TrackingSessionsRepository } from "@/deliveries/tracking/tracking-sessions.repository";

import { db } from "../../../helpers/test-database";
import {
  createRepositoryTestModule,
  resetIntegrationDatabase,
} from "../../helpers/database-harness";
import { INLINE_DELIVERY_EVENT_PROVIDERS } from "../../helpers/inline-delivery-events";
import { createNotificationOrganization } from "../../notifications/notification.fixtures";

const START = new Date("2026-11-18T12:00:00.000Z");

function minutesAfterStart(minutes: number) {
  return new Date(START.getTime() + minutes * 60_000);
}

/** An active load whose driver accepted and started it, in its own organization. */
async function createLoadOnTheRoad() {
  const organization = await createNotificationOrganization("active");

  const [driver] = await db
    .insert(users)
    .values({
      name: "Driver Dan",
      email: `${randomUUID()}@drivers.test`,
      emailVerified: true,
    })
    .returning({ id: users.id, email: users.email });

  if (!driver) {
    throw new Error("Driver fixture was not created");
  }

  const [request] = await db
    .insert(driverRequests)
    .values({
      deliveryId: organization.delivery.id,
      email: driver.email,
      senderId: organization.ownerId,
      matchedUserId: driver.id,
      acceptedBy: driver.id,
      acceptedAt: minutesAfterStart(-120),
      startedAt: minutesAfterStart(-90),
      state: "accepted",
    })
    .returning({ id: driverRequests.id });

  if (!request) {
    throw new Error("Assignment fixture was not created");
  }

  return { ...organization, driverId: driver.id, requestId: request.id };
}

function checkInsOf(deliveryId: string) {
  return db
    .select()
    .from(deliveryCheckIns)
    .where(eq(deliveryCheckIns.deliveryId, deliveryId));
}

function notificationsOf(deliveryId: string, kind: NotificationKind) {
  return db
    .select({ recipientUserId: notifications.recipientUserId })
    .from(notifications)
    .where(
      and(
        eq(notifications.deliveryId, deliveryId),
        eq(notifications.kind, kind)
      )
    );
}

describe("driver check-ins (integration)", () => {
  let moduleRef: TestingModule;
  let checkIns: DeliveryCheckInsService;
  let driverCheckIns: DriverCheckInsService;

  beforeAll(async () => {
    moduleRef = await createRepositoryTestModule([
      DeliveryCheckInsRepository,
      DeliveryCheckInsService,
      DriverCheckInsService,
      DeliveryTransactionsService,
      DeliveryLocksRepository,
      OrganizationLockRepository,
      OrganizationLockService,
      ActivityWriterRepository,
      TrackingCommandsRepository,
      TrackingCommandsService,
      TrackingSessionsRepository,
      DeliveryMessagesRepository,
      DeliveryMessagesService,
      // Delivery facts become notifications at once; queue work is only recorded.
      ...INLINE_DELIVERY_EVENT_PROVIDERS,
    ]);

    checkIns = moduleRef.get(DeliveryCheckInsService);
    driverCheckIns = moduleRef.get(DriverCheckInsService);
  });

  beforeEach(async () => {
    await resetIntegrationDatabase();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(START);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  it("asks the driver once, with a push, and keeps one check-in open", async () => {
    const load = await createLoadOnTheRoad();

    const checkIn = await checkIns.requestManual(
      load.organizationId,
      load.delivery.id,
      load.ownerId
    );

    expect(checkIn).toMatchObject({
      state: "open",
      trigger: "manual",
      expiresAt: minutesAfterStart(10),
    });

    const [driverNotification] = await db
      .select({
        id: notifications.id,
        recipient: notifications.recipientUserId,
      })
      .from(notifications)
      .where(eq(notifications.kind, "driver_check_in_requested"));

    expect(driverNotification?.recipient).toBe(load.driverId);

    const pushes = await db
      .select({ channel: notificationDeliveries.channel })
      .from(notificationDeliveries)
      .where(
        eq(notificationDeliveries.notificationId, driverNotification?.id ?? "")
      );

    expect(pushes).toStrictEqual([{ channel: "push" }]);

    await expect(
      checkIns.requestManual(
        load.organizationId,
        load.delivery.id,
        load.ownerId
      )
    ).rejects.toThrow("already waiting");
  });

  it("refuses a load whose driver has not started, and another organization's load", async () => {
    const load = await createLoadOnTheRoad();
    const other = await createLoadOnTheRoad();

    await db
      .update(driverRequests)
      .set({ startedAt: null })
      .where(eq(driverRequests.id, load.requestId));

    await expect(
      checkIns.requestManual(
        load.organizationId,
        load.delivery.id,
        load.ownerId
      )
    ).rejects.toThrow("no driver on the road");

    await expect(
      checkIns.requestManual(
        load.organizationId,
        other.delivery.id,
        load.ownerId
      )
    ).rejects.toThrow("Delivery not found");
  });

  it("asks automatically at most once an hour, and not while an answer stands", async () => {
    const load = await createLoadOnTheRoad();

    expect(
      await checkIns.requestAutomatic(load.delivery.id, "running_late")
    ).toBe(true);

    const [first] = await checkInsOf(load.delivery.id);

    await driverCheckIns.answer(
      load.driverId,
      load.requestId,
      first?.id ?? "",
      {
        commandId: randomUUID(),
        answer: "stopped_traffic",
        delayMinutes: 30,
        note: null,
        position: null,
      }
    );

    vi.setSystemTime(minutesAfterStart(59));

    expect(
      await checkIns.requestAutomatic(load.delivery.id, "running_late")
    ).toBe(false);

    vi.setSystemTime(minutesAfterStart(61));

    expect(
      await checkIns.requestAutomatic(load.delivery.id, "running_late")
    ).toBe(true);

    expect(await checkInsOf(load.delivery.id)).toHaveLength(2);
  });

  it("tells the organization once when the driver does not reply", async () => {
    const load = await createLoadOnTheRoad();

    await checkIns.requestAutomatic(load.delivery.id, "no_location");

    vi.setSystemTime(minutesAfterStart(9));
    await checkIns.closeEnding(new Date());

    expect(
      await notificationsOf(load.delivery.id, "check_in_unanswered")
    ).toHaveLength(0);

    vi.setSystemTime(minutesAfterStart(11));
    await checkIns.closeEnding(new Date());
    await checkIns.closeEnding(new Date());

    const told = await notificationsOf(load.delivery.id, "check_in_unanswered");

    expect(told.map((row) => row.recipientUserId).toSorted()).toStrictEqual(
      [load.ownerId, load.memberId].toSorted()
    );

    const [checkIn] = await checkInsOf(load.delivery.id);

    expect(checkIn?.state).toBe("expired");
  });

  it("voids an open check-in once the load closes, telling nobody", async () => {
    const load = await createLoadOnTheRoad();

    await checkIns.requestManual(
      load.organizationId,
      load.delivery.id,
      load.ownerId
    );

    await db
      .update(deliveries)
      .set({ status: "cancelled", cancelledAt: new Date() })
      .where(eq(deliveries.id, load.delivery.id));

    vi.setSystemTime(minutesAfterStart(11));
    await checkIns.closeEnding(new Date());

    const [checkIn] = await checkInsOf(load.delivery.id);

    expect(checkIn?.state).toBe("voided");

    expect(
      await notificationsOf(load.delivery.id, "check_in_unanswered")
    ).toHaveLength(0);
  });

  it("records a retried answer once, posts its note to the chat, and rejects a second answer", async () => {
    const load = await createLoadOnTheRoad();

    const { id } = await checkIns.requestManual(
      load.organizationId,
      load.delivery.id,
      load.ownerId
    );

    const answer: AnswerCheckIn = {
      commandId: randomUUID(),
      answer: "stopped_break",
      delayMinutes: 60,
      note: "Fuel and a 30-minute break",
      position: { latitude: 41.99, longitude: 21.42 },
    };

    await driverCheckIns.answer(load.driverId, load.requestId, id, answer);

    const replayed = await driverCheckIns.answer(
      load.driverId,
      load.requestId,
      id,
      answer
    );

    expect(replayed).toMatchObject({
      state: "answered",
      answer: "stopped_break",
      delayMinutes: 60,
    });

    const messages = await db
      .select({ body: deliveryMessages.body })
      .from(deliveryMessages)
      .where(eq(deliveryMessages.deliveryId, load.delivery.id));

    expect(messages).toStrictEqual([{ body: "Fuel and a 30-minute break" }]);

    expect(
      await notificationsOf(load.delivery.id, "check_in_answered")
    ).toHaveLength(2);

    const answeredEntries = await db
      .select({ id: deliveryActivityEvents.id })
      .from(deliveryActivityEvents)
      .where(eq(deliveryActivityEvents.id, `check-in:${id}:answered`));

    expect(answeredEntries).toHaveLength(1);

    await expect(
      driverCheckIns.answer(load.driverId, load.requestId, id, {
        ...answer,
        commandId: randomUUID(),
      })
    ).rejects.toThrow("already answered");
  });

  it("hides a check-in from another driver and rejects a late answer", async () => {
    const load = await createLoadOnTheRoad();
    const other = await createLoadOnTheRoad();

    const { id } = await checkIns.requestManual(
      load.organizationId,
      load.delivery.id,
      load.ownerId
    );

    await expect(
      driverCheckIns.findOpen(other.driverId, load.requestId)
    ).rejects.toThrow();

    await expect(
      driverCheckIns.answer(other.driverId, other.requestId, id, {
        commandId: randomUUID(),
        answer: "on_my_way",
        delayMinutes: null,
        note: null,
        position: null,
      })
    ).rejects.toThrow("Check-in not found");

    const waiting = await driverCheckIns.findOpen(
      load.driverId,
      load.requestId
    );

    expect(waiting.checkIn?.id).toBe(id);

    vi.setSystemTime(minutesAfterStart(10));

    // Past its reply window the driver no longer sees it, and cannot answer.
    const ended = await driverCheckIns.findOpen(load.driverId, load.requestId);

    expect(ended.checkIn).toBeNull();

    await expect(
      driverCheckIns.answer(load.driverId, load.requestId, id, {
        commandId: randomUUID(),
        answer: "on_my_way",
        delayMinutes: null,
        note: null,
        position: null,
      })
    ).rejects.toThrow("expired");
  });
});
