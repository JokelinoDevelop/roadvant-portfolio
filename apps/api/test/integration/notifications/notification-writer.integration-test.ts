import { randomUUID } from "node:crypto";

import { TransactionHost } from "@nestjs-cls/transactional";
import type { TestingModule } from "@nestjs/testing";
import { eq, sql } from "drizzle-orm";

import type { DrizzleTransactionAdapter } from "@/core/database/database.provider";
import {
  memberCustomerAccess,
  members,
  notificationDeliveries,
  notificationPreferences,
  notifications,
  teamCustomers,
  teamMembers,
  teams,
  users,
} from "@/core/database/schemas";
import { DeliveryLocksRepository } from "@/deliveries/delivery/delivery-locks.repository";
import { deliveryCompletedNotification } from "@/notifications/notification-events";
import { NotificationRecipientsRepository } from "@/notifications/notification-recipients.repository";
import { NotificationWriterRepository } from "@/notifications/notification-writer.repository";
import { NotificationWriter } from "@/notifications/notification-writer.service";

import { db } from "../../helpers/test-database";
import { trackingGate } from "../deliveries/tracking/tracking.fixtures";
import {
  createRepositoryTestModule,
  resetIntegrationDatabase,
} from "../helpers/database-harness";
import { createNotificationOrganization } from "./notification.fixtures";

function recipientsOf(deliveryId: string) {
  return db
    .select({ recipientUserId: notifications.recipientUserId })
    .from(notifications)
    .where(eq(notifications.deliveryId, deliveryId));
}

const completed = (delivery: { id: string; loadNumber: string }) =>
  deliveryCompletedNotification({
    deliveryId: delivery.id,
    loadNumber: delivery.loadNumber,
  });

describe("notification writer (integration)", () => {
  let moduleRef: TestingModule;
  let writer: NotificationWriter;
  let host: TransactionHost<DrizzleTransactionAdapter>;

  beforeAll(async () => {
    moduleRef = await createRepositoryTestModule([
      NotificationRecipientsRepository,
      NotificationWriterRepository,
      NotificationWriter,
      DeliveryLocksRepository,
    ]);

    writer = moduleRef.get(NotificationWriter);
    host = moduleRef.get(TransactionHost);
  });

  beforeEach(async () => {
    await resetIntegrationDatabase();
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  it("notifies the organization's other members, never the actor or another organization", async () => {
    const organization = await createNotificationOrganization();
    const otherOrganization = await createNotificationOrganization();

    await writer.notifyOrganization(
      organization.organizationId,
      completed(organization.delivery),
      organization.ownerId
    );

    expect(await recipientsOf(organization.delivery.id)).toEqual([
      { recipientUserId: organization.memberId },
    ]);

    const leaked = await db
      .select({ id: notifications.id })
      .from(notifications)
      .where(
        eq(notifications.organizationId, otherOrganization.organizationId)
      );

    expect(leaked).toEqual([]);
  });

  it("notifies only members whose customer access covers the delivery's customer", async () => {
    const organization = await createNotificationOrganization();

    const [onTeam, offTeam] = await db
      .insert(users)
      .values([
        { name: "On the desk", email: `${randomUUID()}@notifications.test` },
        { name: "Other desk", email: `${randomUUID()}@notifications.test` },
      ])
      .returning({ id: users.id });

    if (!onTeam || !offTeam) {
      throw new Error("User fixtures were not created");
    }

    await db.insert(members).values([
      {
        organizationId: organization.organizationId,
        userId: onTeam.id,
        role: "broker",
      },
      {
        organizationId: organization.organizationId,
        userId: offTeam.id,
        role: "broker",
      },
    ]);

    const [desk, otherDesk] = await db
      .insert(teams)
      .values([
        {
          organizationId: organization.organizationId,
          name: "Desk",
          createdBy: organization.ownerId,
        },
        {
          organizationId: organization.organizationId,
          name: "Other desk",
          createdBy: organization.ownerId,
        },
      ])
      .returning({ id: teams.id });

    if (!desk || !otherDesk) {
      throw new Error("Team fixtures were not created");
    }

    await db.insert(teamCustomers).values({
      organizationId: organization.organizationId,
      teamId: desk.id,
      customerId: organization.delivery.customerId,
    });

    await db.insert(teamMembers).values([
      {
        organizationId: organization.organizationId,
        teamId: desk.id,
        userId: onTeam.id,
      },
      {
        organizationId: organization.organizationId,
        teamId: otherDesk.id,
        userId: offTeam.id,
      },
    ]);

    await writer.notifyOrganization(
      organization.organizationId,
      completed(organization.delivery),
      null
    );

    const rows = await recipientsOf(organization.delivery.id);

    const recipients = rows.map(({ recipientUserId }) => recipientUserId);

    expect(recipients.toSorted()).toStrictEqual(
      [organization.ownerId, organization.memberId, onTeam.id].toSorted()
    );
  });

  it("stores one row per recipient when the same occurrence is written twice", async () => {
    const organization = await createNotificationOrganization();
    const event = completed(organization.delivery);

    await writer.notifyOrganization(organization.organizationId, event, null);
    await writer.notifyOrganization(organization.organizationId, event, null);

    expect(await recipientsOf(organization.delivery.id)).toHaveLength(2);
  });

  it("rolls the notification back with the change that caused it", async () => {
    const organization = await createNotificationOrganization();

    await expect(
      host.withTransaction(async () => {
        await writer.notifyOrganization(
          organization.organizationId,
          completed(organization.delivery),
          null
        );

        throw new Error("The causing change failed");
      })
    ).rejects.toThrow("The causing change failed");

    expect(await recipientsOf(organization.delivery.id)).toEqual([]);
  });

  it("rejects a payload that does not match its kind", async () => {
    const organization = await createNotificationOrganization();

    await expect(
      writer.notifyOrganization(
        organization.organizationId,
        // @ts-expect-error -- A stop notification without its stop label.
        {
          kind: "stop_arrived",
          deliveryId: organization.delivery.id,
          dedupeKey: "stop_arrived:broken",
          payload: { loadNumber: organization.delivery.loadNumber },
        },
        null
      )
    ).rejects.toThrow();

    expect(await recipientsOf(organization.delivery.id)).toEqual([]);
  });

  it("notifies a driver whose lock another transaction holds", async () => {
    const organization = await createNotificationOrganization();
    const locks = moduleRef.get(DeliveryLocksRepository);
    const locked = trackingGate();
    const release = trackingGate();

    // Accepting holds the driver's lock while it waits for the delivery.
    const holder = host.withTransaction(async () => {
      await locks.lockDrivers([organization.memberId]);
      locked.resolve();
      await release.promise;
    });

    await locked.promise;

    try {
      // A resend holding that delivery notifies the driver: its foreign-key
      // check on the driver's row must not wait for the lock.
      await db.transaction(async (tx) => {
        await tx.execute(sql`SET LOCAL lock_timeout = '2s'`);

        await tx.insert(notifications).values({
          organizationId: organization.organizationId,
          recipientUserId: organization.memberId,
          kind: "delivery_completed",
          deliveryId: organization.delivery.id,
          payload: { loadNumber: organization.delivery.loadNumber },
          dedupeKey: "lock-check",
        });
      });
    } finally {
      release.resolve();
    }

    await holder;

    expect(await recipientsOf(organization.delivery.id)).toEqual([
      { recipientUserId: organization.memberId },
    ]);
  });

  it("applies a choice only to its own organization and kind", async () => {
    const muting = await createNotificationOrganization();
    const other = await createNotificationOrganization();
    const personId = muting.memberId;

    await db.insert(members).values({
      organizationId: other.organizationId,
      userId: personId,
      role: "dispatcher",
    });

    await db.insert(memberCustomerAccess).values({
      organizationId: other.organizationId,
      userId: personId,
      access: "all",
    });

    // Muted in the first organization, and a different kind muted in the second.
    await db.insert(notificationPreferences).values([
      {
        userId: personId,
        organizationId: muting.organizationId,
        kind: "delivery_completed",
        inApp: false,
        email: false,
      },
      {
        userId: personId,
        organizationId: other.organizationId,
        kind: "stop_arrived",
        inApp: false,
        email: false,
      },
    ]);

    await writer.notifyOrganization(
      muting.organizationId,
      completed(muting.delivery),
      null
    );

    await writer.notifyOrganization(
      other.organizationId,
      completed(other.delivery),
      null
    );

    expect(await recipientsOf(muting.delivery.id)).toEqual([
      { recipientUserId: muting.ownerId },
    ]);

    const otherRecipients = await recipientsOf(other.delivery.id);

    expect(
      otherRecipients.map(({ recipientUserId }) => recipientUserId).toSorted()
    ).toEqual([other.ownerId, other.memberId, personId].toSorted());
  });

  it("records an email only for recipients who get the kind by email", async () => {
    const organization = await createNotificationOrganization();

    await db.insert(notificationPreferences).values({
      userId: organization.memberId,
      organizationId: organization.organizationId,
      kind: "request_declined",
      inApp: true,
      email: false,
    });

    const inserted = await writer.notifyOrganization(
      organization.organizationId,
      {
        kind: "request_declined",
        deliveryId: organization.delivery.id,
        dedupeKey: "request_declined:request-1",
        payload: {
          loadNumber: organization.delivery.loadNumber,
          driverEmail: "driver@notifications.test",
        },
      },
      null
    );

    const emailed = await db
      .select({ recipientUserId: notifications.recipientUserId })
      .from(notificationDeliveries)
      .innerJoin(
        notifications,
        eq(notifications.id, notificationDeliveries.notificationId)
      )
      .where(eq(notificationDeliveries.channel, "email"));

    expect(inserted).toHaveLength(2);
    expect(emailed).toEqual([{ recipientUserId: organization.ownerId }]);
  });
});
