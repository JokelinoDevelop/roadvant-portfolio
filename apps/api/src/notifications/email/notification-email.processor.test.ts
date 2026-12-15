import { sendDeliveryNotificationMail } from "@roadvant/email";
import type { Job } from "bullmq";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { mock } from "vitest-mock-extended";

import type { IEnv } from "@/env";

import { NotificationEmailProcessor } from "./notification-email.processor";
import { NotificationEmailReconciler } from "./notification-email.reconciler";
import type { NotificationEmailRepository } from "./notification-email.repository";

vi.mock(import("@/env"), async () => {
  const { mock: mockEnv } = await import("vitest-mock-extended");

  return { env: mockEnv<IEnv>({ WEB_APP_URL: "https://app.test" }) };
});

vi.mock(import("@roadvant/email"), async (importOriginal) => {
  const actual = await importOriginal();

  return {
    ...actual,
    sendDeliveryNotificationMail:
      vi.fn<typeof actual.sendDeliveryNotificationMail>(),
  };
});

const EMAIL_ID = "00000000-0000-4000-8000-000000000001";

function job(attemptsMade = 0) {
  return mock<Job<unknown>>({
    data: { emailId: EMAIL_ID },
    attemptsMade,
    opts: { attempts: 3 },
  });
}

describe(NotificationEmailProcessor, () => {
  let emails: ReturnType<typeof mock<NotificationEmailRepository>>;
  let processor: NotificationEmailProcessor;

  beforeEach(() => {
    vi.resetAllMocks();
    emails = mock<NotificationEmailRepository>();

    processor = new NotificationEmailProcessor(
      emails,
      mock<NotificationEmailReconciler>()
    );

    emails.findForSending.mockResolvedValue({
      status: "pending",
      kind: "request_declined",
      payload: { loadNumber: "L-100", driverEmail: "driver@example.com" },
      deliveryId: "delivery-1",
      recipientEmail: "dispatcher@example.com",
      isMember: true,
      canSeeDelivery: true,
      outsideEmailHours: false,
      attemptCount: 0,
    });
  });

  it("emails the inbox's sentence with links to the delivery and settings", async () => {
    await processor.process(job());

    expect(sendDeliveryNotificationMail).toHaveBeenCalledWith(
      "dispatcher@example.com",
      {
        title: "Request declined",
        sentence: "driver@example.com declined L-100.",
        loadNumber: "L-100",
        deliveryUrl: "https://app.test/deliveries/delivery-1",
        settingsUrl: "https://app.test/settings?section=notifications",
      }
    );

    expect(emails.finish).toHaveBeenCalledWith(
      EMAIL_ID,
      "sent",
      expect.any(Date)
    );
  });

  it("skips a recipient who has left the organization", async () => {
    emails.findForSending.mockResolvedValue({
      status: "pending",
      kind: "request_declined",
      payload: { loadNumber: "L-100", driverEmail: "driver@example.com" },
      deliveryId: "delivery-1",
      recipientEmail: "former@example.com",
      isMember: false,
      canSeeDelivery: false,
      outsideEmailHours: false,
      attemptCount: 0,
    });

    await processor.process(job());

    expect(sendDeliveryNotificationMail).not.toHaveBeenCalled();

    expect(emails.finish).toHaveBeenCalledWith(
      EMAIL_ID,
      "skipped",
      expect.any(Date)
    );
  });

  it("skips a notification written outside the recipient's email hours", async () => {
    emails.findForSending.mockResolvedValue({
      status: "pending",
      kind: "request_declined",
      payload: { loadNumber: "L-100", driverEmail: "driver@example.com" },
      deliveryId: "delivery-1",
      recipientEmail: "dispatcher@example.com",
      isMember: true,
      canSeeDelivery: true,
      outsideEmailHours: true,
      attemptCount: 0,
    });

    await processor.process(job());

    expect(sendDeliveryNotificationMail).not.toHaveBeenCalled();

    expect(emails.finish).toHaveBeenCalledWith(
      EMAIL_ID,
      "skipped",
      expect.any(Date)
    );
  });

  it("keeps the email pending for a retry when sending fails before the last attempt", async () => {
    vi.mocked(sendDeliveryNotificationMail).mockRejectedValue(
      new Error("SMTP down")
    );

    await expect(processor.process(job(0))).rejects.toThrow("SMTP down");

    expect(emails.recordRetry).toHaveBeenCalledWith(EMAIL_ID, expect.any(Date));
    expect(emails.finish).not.toHaveBeenCalled();
  });

  it("records the email failed on the last attempt", async () => {
    vi.mocked(sendDeliveryNotificationMail).mockRejectedValue(
      new Error("SMTP down")
    );

    await expect(processor.process(job(2))).rejects.toThrow("SMTP down");

    expect(emails.finish).toHaveBeenCalledWith(
      EMAIL_ID,
      "failed",
      expect.any(Date)
    );
  });
});
