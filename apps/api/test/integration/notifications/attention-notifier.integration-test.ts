import { randomUUID } from "node:crypto";

import { getQueueToken } from "@nestjs/bullmq";
import type { TestingModule } from "@nestjs/testing";
import { eq } from "drizzle-orm";

import {
  deliveryCheckIns,
  deliveryCustomerNotices,
  deliveryStops,
  deliveryTrackingSessions,
  driverRequests,
  notifications,
  organizations,
} from "@/core/database/schemas";
import { OrganizationLockRepository } from "@/core/organization-lock/organization-lock.repository";
import { OrganizationLockService } from "@/core/organization-lock/organization-lock.service";
import { OutboxWriter } from "@/core/outbox/outbox-writer.service";
import { ActivityWriterRepository } from "@/deliveries/activity/activity-writer.repository";
import { DeliveryCheckInsRepository } from "@/deliveries/check-ins/delivery-check-ins.repository";
import { DeliveryCheckInsService } from "@/deliveries/check-ins/delivery-check-ins.service";
import { CustomerNoticesService } from "@/deliveries/customer-notices/customer-notices.service";
import { DeliveryLocksRepository } from "@/deliveries/delivery/delivery-locks.repository";
import { DeliveryTransactionsService } from "@/deliveries/delivery/delivery-transactions.service";
import { TrackingWakeRepository } from "@/deliveries/tracking/wake/tracking-wake.repository";
import { TrackingWakeService } from "@/deliveries/tracking/wake/tracking-wake.service";
import { AttentionCandidatesRepository } from "@/notifications/detection/attention-candidates.repository";
import {
  ATTENTION_SCAN_QUEUE,
  AttentionNotifier,
} from "@/notifications/detection/attention-notifier";
import { NotificationRecipientsRepository } from "@/notifications/notification-recipients.repository";
import { NotificationWriterRepository } from "@/notifications/notification-writer.repository";
import { NotificationWriter } from "@/notifications/notification-writer.service";
import { TrackingWakeQueue } from "@/notifications/push/tracking-wake.queue";

import { db } from "../../helpers/test-database";
import {
  createRepositoryTestModule,
  resetIntegrationDatabase,
} from "../helpers/database-harness";
import { createNotificationOrganization } from "./notification.fixtures";

type NotificationOrganization = Awaited<
  ReturnType<typeof createNotificationOrganization>
>;

const minutesFromNow = (minutes: number) =>
  new Date(Date.now() + minutes * 60_000);

/**
 * The driver's stored route says they reach the next stop three hours from
 * now, past a window that closes in thirty minutes. Returns that stop's id.
 */
async function makeRunningLate({
  organizationId,
  ownerId,
  delivery,
}: NotificationOrganization) {
  const [stop] = await db
    .insert(deliveryStops)
    .values({
      deliveryId: delivery.id,
      position: 0,
      type: "dropoff",
      locationName: "Acme Receiving",
      timeZone: "America/Chicago",
      appointmentEnd: minutesFromNow(30),
      latitude: 41.88,
      longitude: -87.63,
      geocodeStatus: "resolved",
    })
    .returning({ id: deliveryStops.id });

  const [request] = await db
    .insert(driverRequests)
    .values({
      deliveryId: delivery.id,
      email: "driver@notifications.test",
      senderId: ownerId,
      matchedUserId: ownerId,
      state: "accepted",
    })
    .returning({ id: driverRequests.id });

  if (!stop || !request) {
    throw new Error("Running-late fixture was not created");
  }

  await db.insert(deliveryTrackingSessions).values({
    id: randomUUID(),
    organizationId,
    deliveryId: delivery.id,
    requestId: request.id,
    driverId: ownerId,
    installationId: randomUUID(),
    serverStartedAt: minutesFromNow(-5),
    clientStartedAt: minutesFromNow(-5),
    remainingStopId: stop.id,
    remainingStopLatitude: 41.88,
    remainingStopLongitude: -87.63,
    remainingPointAt: minutesFromNow(-1),
    remainingDistanceMeters: 300_000,
    remainingDurationSeconds: 3 * 60 * 60,
  });

  return stop.id;
}

function checkInsOf(deliveryId: string) {
  return db
    .select({
      trigger: deliveryCheckIns.trigger,
      state: deliveryCheckIns.state,
    })
    .from(deliveryCheckIns)
    .where(eq(deliveryCheckIns.deliveryId, deliveryId));
}

function notificationsOf(deliveryId: string) {
  return db
    .select({
      kind: notifications.kind,
      recipientUserId: notifications.recipientUserId,
      organizationId: notifications.organizationId,
      payload: notifications.payload,
    })
    .from(notifications)
    .where(eq(notifications.deliveryId, deliveryId));
}

describe("attention notifier (integration)", () => {
  let moduleRef: TestingModule;
  let notifier: AttentionNotifier;

  // Mailing the customer is the notices service's own test; the scan decides
  // who is due one.
  const sendAutomatic = vi.fn<CustomerNoticesService["sendAutomatic"]>();

  beforeAll(async () => {
    moduleRef = await createRepositoryTestModule([
      AttentionCandidatesRepository,
      NotificationRecipientsRepository,
      NotificationWriterRepository,
      NotificationWriter,
      AttentionNotifier,
      // The scan's scheduler queue; the test runs scans itself.
      { provide: getQueueToken(ATTENTION_SCAN_QUEUE), useValue: {} },
      DeliveryCheckInsRepository,
      DeliveryCheckInsService,
      DeliveryTransactionsService,
      DeliveryLocksRepository,
      OrganizationLockRepository,
      OrganizationLockService,
      ActivityWriterRepository,
      // Post-commit work is not what this test covers.
      { provide: OutboxWriter, useValue: { add: vi.fn() } },
      TrackingWakeRepository,
      TrackingWakeService,
      { provide: TrackingWakeQueue, useValue: { enqueue: vi.fn() } },
      { provide: CustomerNoticesService, useValue: { sendAutomatic } },
    ]);

    notifier = moduleRef.get(AttentionNotifier);
  });

  beforeEach(async () => {
    sendAutomatic.mockReset();
    await resetIntegrationDatabase();
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  it("notifies a running-late delivery once across scans, only within its organization", async () => {
    const late = await createNotificationOrganization();
    const onTime = await createNotificationOrganization();
    await makeRunningLate(late);

    await notifier.runOnce();
    await notifier.runOnce();

    const rows = await notificationsOf(late.delivery.id);

    expect(rows).toHaveLength(2);

    expect(rows.map((row) => row.recipientUserId).toSorted()).toEqual(
      [late.ownerId, late.memberId].toSorted()
    );

    expect(rows[0]).toMatchObject({
      kind: "running_late",
      organizationId: late.organizationId,
      payload: {
        loadNumber: late.delivery.loadNumber,
        stopLabel: "Acme Receiving",
      },
    });

    expect(await notificationsOf(onTime.delivery.id)).toEqual([]);
  });

  it("asks the driver of a running-late load to check in once its trip has started", async () => {
    const late = await createNotificationOrganization();
    await makeRunningLate(late);

    await notifier.runOnce();
    expect(await checkInsOf(late.delivery.id)).toEqual([]);

    await db
      .update(driverRequests)
      .set({ startedAt: minutesFromNow(-60) })
      .where(eq(driverRequests.deliveryId, late.delivery.id));

    await notifier.runOnce();
    await notifier.runOnce();

    expect(await checkInsOf(late.delivery.id)).toEqual([
      { trigger: "running_late", state: "open" },
    ]);
  });

  it("emails the customer about a new delay only where the organization asked for it, until they were told", async () => {
    const emailing = await createNotificationOrganization();
    const silent = await createNotificationOrganization();
    const stopId = await makeRunningLate(emailing);
    await makeRunningLate(silent);

    await db
      .update(organizations)
      .set({ delayEmailsEnabled: true })
      .where(eq(organizations.id, emailing.organizationId));

    await notifier.runOnce();

    expect(sendAutomatic.mock.calls).toEqual([
      [emailing.organizationId, emailing.delivery.id, stopId],
    ]);

    // Told about this stop, by the scan or by a dispatcher: not again.
    await db.insert(deliveryCustomerNotices).values({
      organizationId: emailing.organizationId,
      deliveryId: emailing.delivery.id,
      stopId,
      stopLabel: "Acme Receiving",
      etaAt: minutesFromNow(180),
      recipients: ["receiving@acme.test"],
      includedTrackingLink: false,
    });

    await notifier.runOnce();

    expect(sendAutomatic).toHaveBeenCalledOnce();
  });

  it("notifies an expired request once across scans", async () => {
    const organization =
      await createNotificationOrganization("awaiting_driver");

    await db.insert(driverRequests).values({
      deliveryId: organization.delivery.id,
      email: "slow@notifications.test",
      senderId: organization.ownerId,
      sentAt: minutesFromNow(-60),
      expiresAt: minutesFromNow(-1),
    });

    await notifier.runOnce();
    await notifier.runOnce();

    const rows = await notificationsOf(organization.delivery.id);

    expect(rows).toHaveLength(2);
    expect(rows.every((row) => row.kind === "request_expired")).toBe(true);

    expect(rows[0]?.payload).toEqual({
      loadNumber: organization.delivery.loadNumber,
      driverEmail: "slow@notifications.test",
    });
  });

  it("does not notify a pending request before its expiry", async () => {
    const organization =
      await createNotificationOrganization("awaiting_driver");

    await db.insert(driverRequests).values({
      deliveryId: organization.delivery.id,
      email: "prompt@notifications.test",
      senderId: organization.ownerId,
      expiresAt: minutesFromNow(30),
    });

    await notifier.runOnce();

    expect(await notificationsOf(organization.delivery.id)).toEqual([]);
  });
});
