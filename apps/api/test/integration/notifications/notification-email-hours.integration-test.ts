import type { TestingModule } from "@nestjs/testing";
import { eq } from "drizzle-orm";

import {
  notificationDeliveries,
  notificationEmailHours,
  notifications,
  organizations,
} from "@/core/database/schemas";
import { NotificationEmailRepository } from "@/notifications/email/notification-email.repository";

import { db } from "../../helpers/test-database";
import {
  createRepositoryTestModule,
  resetIntegrationDatabase,
} from "../helpers/database-harness";
import { createNotificationOrganization } from "./notification.fixtures";

/** Monday to Friday, 8 AM to 6 PM. */
const WEEKDAY_HOURS = {
  enabled: true,
  startMinute: 8 * 60,
  endMinute: 18 * 60,
  days: [1, 2, 3, 4, 5],
};

describe("notification email hours (integration)", () => {
  let moduleRef: TestingModule;
  let emails: NotificationEmailRepository;
  let fixture: Awaited<ReturnType<typeof createNotificationOrganization>>;

  beforeAll(async () => {
    moduleRef = await createRepositoryTestModule([NotificationEmailRepository]);
    emails = moduleRef.get(NotificationEmailRepository);
  });

  beforeEach(async () => {
    await resetIntegrationDatabase();
    fixture = await createNotificationOrganization();

    await db
      .update(organizations)
      .set({ timeZone: "America/Chicago" })
      .where(eq(organizations.id, fixture.organizationId));
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  /** An email to the member for a notification written at `createdAt`. */
  async function emailWrittenAt(createdAt: string) {
    const [notification] = await db
      .insert(notifications)
      .values({
        organizationId: fixture.organizationId,
        recipientUserId: fixture.memberId,
        kind: "delivery_completed",
        deliveryId: fixture.delivery.id,
        payload: { loadNumber: fixture.delivery.loadNumber },
        dedupeKey: `delivery_completed:${createdAt}`,
        createdAt: new Date(createdAt),
      })
      .returning({ id: notifications.id });

    const [email] = await db
      .insert(notificationDeliveries)
      .values({ notificationId: notification?.id ?? "", channel: "email" })
      .returning({ id: notificationDeliveries.id });

    const row = await emails.findForSending(email?.id ?? "");

    return row?.outsideEmailHours;
  }

  async function setHours(hours: typeof WEEKDAY_HOURS) {
    await db.insert(notificationEmailHours).values({
      ...hours,
      userId: fixture.memberId,
      organizationId: fixture.organizationId,
    });
  }

  it("sends anything when the person never set hours", async () => {
    // Saturday, 3 AM in Chicago.
    await expect(emailWrittenAt("2026-11-28T09:00:00Z")).resolves.toBe(false);
  });

  it("reads the hours on the organization's clock, start included and end excluded", async () => {
    await setHours(WEEKDAY_HOURS);

    // Wednesday, November 25 2026 in Chicago (UTC-6).
    await expect(emailWrittenAt("2026-11-25T14:00:00Z")).resolves.toBe(false);
    await expect(emailWrittenAt("2026-11-25T13:59:00Z")).resolves.toBe(true);
    await expect(emailWrittenAt("2026-11-25T23:59:00Z")).resolves.toBe(false);
    await expect(emailWrittenAt("2026-11-26T00:00:00Z")).resolves.toBe(true);
  });

  it("skips days not worked", async () => {
    await setHours(WEEKDAY_HOURS);

    // Saturday noon in Chicago.
    await expect(emailWrittenAt("2026-11-28T18:00:00Z")).resolves.toBe(true);
  });

  it("sends anything while the hours are turned off", async () => {
    await setHours({ ...WEEKDAY_HOURS, enabled: false });

    await expect(emailWrittenAt("2026-11-28T18:00:00Z")).resolves.toBe(false);
  });
});
