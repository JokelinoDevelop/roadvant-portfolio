import { Processor } from "@nestjs/bullmq";
import { Injectable, Logger } from "@nestjs/common";
import { sendDeliveryNotificationMail } from "@roadvant/email";
import {
  notificationSentence,
  notificationTitle,
} from "@roadvant/shared/notification-copy";
import { notificationContentSchema } from "@roadvant/shared/notifications";
import type { Job } from "bullmq";
import { z } from "zod";

import { LoggedWorkerHost } from "@/core/queue/logged-worker-host";
import { env } from "@/env";

import {
  NOTIFICATION_EMAIL_ATTEMPTS,
  NOTIFICATION_EMAIL_QUEUE,
} from "./notification-email.queue";
import {
  NOTIFICATION_EMAIL_RECONCILE_JOB,
  NotificationEmailReconciler,
} from "./notification-email.reconciler";
import { NotificationEmailRepository } from "./notification-email.repository";

const sendJobSchema = z.object({ emailId: z.uuid() });

/** Settings opens on its notifications section. */
const NOTIFICATION_SETTINGS_PATH = "/settings?section=notifications";

/**
 * Emails a notification to a member of the broker's team, in the words the
 * web inbox uses. Any failure counts as an attempt; after the last the email
 * is recorded as failed. The in-app notification is untouched either way.
 * Delivery is at least once: a failure after SMTP accepted the mail (such as
 * recording it as sent) retries, so a rare duplicate is possible.
 */
// 5: one email per row, I/O bound; a burst drains in parallel.
@Processor(NOTIFICATION_EMAIL_QUEUE, { concurrency: 5 })
@Injectable()
export class NotificationEmailProcessor extends LoggedWorkerHost {
  private readonly logger = new Logger(NotificationEmailProcessor.name);

  constructor(
    private readonly emails: NotificationEmailRepository,
    private readonly reconciler: NotificationEmailReconciler
  ) {
    super();
  }

  async process(job: Job<unknown>) {
    if (job.name === NOTIFICATION_EMAIL_RECONCILE_JOB) {
      await this.reconciler.runOnce();

      return;
    }

    const { emailId } = sendJobSchema.parse(job.data);

    try {
      await this.send(emailId);
    } catch (error) {
      await this.recordFailedAttempt(job, emailId);

      throw error;
    }
  }

  private async send(emailId: string) {
    const email = await this.emails.findForSending(emailId);

    if (email?.status !== "pending") {
      return;
    }

    // A job lost after recorded attempts is re-queued with fresh BullMQ
    // attempts; the row's own count keeps the total bounded.
    if (email.attemptCount >= NOTIFICATION_EMAIL_ATTEMPTS) {
      await this.emails.finish(emailId, "failed", new Date());

      return;
    }

    if (!email.isMember || !email.deliveryId) {
      await this.emails.finish(emailId, "skipped", new Date());

      return;
    }

    if (!email.canSeeDelivery) {
      this.logger.log(
        `Skipped notification email ${emailId}: the recipient no longer sees the delivery's customer`
      );

      await this.emails.finish(emailId, "skipped", new Date());

      return;
    }

    if (email.outsideEmailHours) {
      await this.emails.finish(emailId, "skipped", new Date());

      return;
    }

    const content = notificationContentSchema.parse({
      kind: email.kind,
      payload: email.payload,
    });

    await sendDeliveryNotificationMail(email.recipientEmail, {
      title: notificationTitle(content.kind),
      sentence: notificationSentence(content),
      loadNumber: content.payload.loadNumber,
      deliveryUrl: new URL(
        `/deliveries/${email.deliveryId}`,
        env.WEB_APP_URL
      ).toString(),
      settingsUrl: new URL(
        NOTIFICATION_SETTINGS_PATH,
        env.WEB_APP_URL
      ).toString(),
    });

    await this.emails.finish(emailId, "sent", new Date());
  }

  private async recordFailedAttempt(job: Job<unknown>, emailId: string) {
    const attempts = job.opts.attempts ?? NOTIFICATION_EMAIL_ATTEMPTS;

    if (job.attemptsMade + 1 >= attempts) {
      await this.emails.finish(emailId, "failed", new Date());

      return;
    }

    await this.emails.recordRetry(emailId, new Date());
  }
}
