import { Processor } from "@nestjs/bullmq";
import { Injectable, Logger } from "@nestjs/common";
import { sendApproachingStopMail } from "@roadvant/email";
import type { Job } from "bullmq";

import { LoggedWorkerHost } from "@/core/queue/logged-worker-host";

import {
  APPROACH_EMAIL_ATTEMPTS,
  ApproachAlertsRepository,
} from "./approach-alerts.repository";
import { APPROACH_EMAIL_QUEUE } from "./approach-email.queue";
import type { ApproachEmailJob } from "./approach-email.queue";
import {
  APPROACH_EMAIL_RECONCILE_JOB,
  ApproachEmailReconciler,
} from "./approach-email.reconciler";

/**
 * Sends one approach email. The attempt is counted before sending, so a
 * crash cannot reset the budget; after the last failed attempt it is
 * `failed`. Delivery is at least once: a failure after the mail server
 * accepted it can repeat it.
 */
@Processor(APPROACH_EMAIL_QUEUE, { concurrency: 2 })
@Injectable()
export class ApproachEmailProcessor extends LoggedWorkerHost {
  private readonly logger = new Logger(ApproachEmailProcessor.name);

  constructor(
    private readonly approach: ApproachAlertsRepository,
    private readonly reconciler: ApproachEmailReconciler
  ) {
    super();
  }

  async process(job: Job<ApproachEmailJob>) {
    if (job.name === APPROACH_EMAIL_RECONCILE_JOB) {
      await this.reconciler.runOnce();

      return;
    }

    const { emailId } = job.data;
    const email = await this.approach.claimEmail(emailId);

    if (!email) {
      await this.approach.finishEmail(emailId, "failed");

      return;
    }

    try {
      await sendApproachingStopMail(email.to, {
        organizationName: email.organizationName,
        reference: email.reference,
        stopPlace:
          [email.city, email.region].filter(Boolean).join(", ") || "the stop",
      });

      await this.approach.finishEmail(emailId, "sent");
    } catch {
      // Never log the error object: mail errors can echo the recipient.
      this.logger.warn(`Approach email ${emailId} was not sent`);

      if (email.attempts >= APPROACH_EMAIL_ATTEMPTS) {
        await this.approach.finishEmail(emailId, "failed");
      }
    }
  }
}
