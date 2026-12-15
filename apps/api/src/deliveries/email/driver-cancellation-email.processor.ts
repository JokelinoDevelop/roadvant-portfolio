import { Processor } from "@nestjs/bullmq";
import { Injectable, Logger } from "@nestjs/common";
import { sendDriverCancellationMail } from "@roadvant/email";
import type { Job } from "bullmq";

import { LoggedWorkerHost } from "@/core/queue/logged-worker-host";
import { env } from "@/env";

import { DriverCancellationEmailOutcomeService } from "./driver-cancellation-email-outcome.service";
import {
  CANCELLATION_EMAIL_MAX_ATTEMPTS,
  CANCELLATION_EMAIL_QUEUE,
} from "./driver-cancellation-email.constants";
import {
  CANCELLATION_EMAIL_RECONCILE_JOB,
  DriverCancellationEmailReconciler,
} from "./driver-cancellation-email.reconciler";
import { DriverCancellationEmailRepository } from "./driver-cancellation-email.repository";

// 5: each job claims its own cancellation row and waits on SMTP.
@Processor(CANCELLATION_EMAIL_QUEUE, { concurrency: 5 })
@Injectable()
export class DriverCancellationEmailProcessor extends LoggedWorkerHost {
  private readonly logger = new Logger(DriverCancellationEmailProcessor.name);
  constructor(
    private readonly emails: DriverCancellationEmailRepository,
    private readonly outcomes: DriverCancellationEmailOutcomeService,
    private readonly reconciler: DriverCancellationEmailReconciler
  ) {
    super();
  }

  process(job: Job<{ requestId: string }>) {
    if (job.name === CANCELLATION_EMAIL_RECONCILE_JOB) {
      return this.reconciler.runOnce();
    }

    return this.dispatch(job.data.requestId);
  }

  /** Send only a claimed cancellation intent; current invitation/delivery eligibility is irrelevant. */
  async dispatch(requestId: string) {
    const attempt = await this.emails.claim(requestId);

    if (attempt === null) {
      return;
    }

    const context = await this.emails.getContext(requestId);

    if (!context) {
      await this.outcomes.markFailed(
        requestId,
        attempt,
        "Cancellation email context is unavailable"
      );

      return;
    }

    try {
      await sendDriverCancellationMail(context.email, {
        loadNumber: context.loadNumber,
        driverName: context.driverName,
        driverEmail: context.driverEmail,
        cancelledAt: context.cancelledAt.toISOString(),
        deliveryUrl: new URL(
          `/deliveries/${context.deliveryId}`,
          env.WEB_APP_URL
        ).toString(),
      });
    } catch {
      await this.recordMailFailure(requestId, attempt);

      return;
    }

    // Persistence failures after SMTP leave the lease intact for reconciliation.
    // SMTP acceptance is uncertain after a crash, so recovery may send an informational duplicate.
    await this.outcomes.markSent(requestId, attempt);
  }

  private async recordMailFailure(requestId: string, attempt: number) {
    if (attempt >= CANCELLATION_EMAIL_MAX_ATTEMPTS) {
      await this.outcomes.markFailed(
        requestId,
        attempt,
        "Email delivery failed after 3 attempts"
      );

      this.logger.warn(
        `Cancellation email exhausted its attempts for request ${requestId}`
      );

      return;
    }

    await this.emails.releaseForRetry(requestId, attempt);

    this.logger.warn(
      `Cancellation email attempt ${attempt} failed for request ${requestId}`
    );
  }
}
