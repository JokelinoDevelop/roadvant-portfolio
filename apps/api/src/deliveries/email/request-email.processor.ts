import { Processor } from "@nestjs/bullmq";
import { Injectable, Logger } from "@nestjs/common";
import { sendDriverRequestMail } from "@roadvant/email";
import type { Job } from "bullmq";

import { LoggedWorkerHost } from "@/core/queue/logged-worker-host";
import { env } from "@/env";

import { DeliveryStatus, DriverRequestState } from "../delivery.enums";
import { RequestEmailOutcomeService } from "./request-email-outcome.service";
import {
  DRIVER_REQUEST_EMAIL_ATTEMPTS,
  DRIVER_REQUEST_EMAIL_QUEUE,
} from "./request-email.queue";
import {
  DRIVER_REQUEST_EMAIL_RECONCILE_JOB,
  RequestEmailReconciler,
} from "./request-email.reconciler";
import { RequestEmailDispatchRepository } from "./request-email.repository";

const CLAIM_LEASE_MS = 5 * 60 * 1000;
const FAILURE_SUMMARY_MAX_LENGTH = 300;

// 5: each job claims its own dispatch row and waits on SMTP, not the CPU.
@Processor(DRIVER_REQUEST_EMAIL_QUEUE, { concurrency: 5 })
@Injectable()
export class RequestEmailProcessor extends LoggedWorkerHost {
  private readonly logger = new Logger(RequestEmailProcessor.name);

  constructor(
    private readonly emailDispatchRepository: RequestEmailDispatchRepository,
    private readonly emailOutcomeService: RequestEmailOutcomeService,
    private readonly reconciler: RequestEmailReconciler
  ) {
    super();
  }

  async process(job: Job<{ dispatchId: string }>) {
    if (job.name === DRIVER_REQUEST_EMAIL_RECONCILE_JOB) {
      await this.reconciler.runOnce();

      return;
    }

    const { dispatchId } = job.data;

    const claimAttempt = await this.emailDispatchRepository.claim(
      dispatchId,
      CLAIM_LEASE_MS
    );

    if (claimAttempt === null) {
      return;
    }

    const context = await this.emailDispatchRepository.getContext(dispatchId);

    // An offer is mailed while it is open; an assignment while it stands.
    if (
      !context ||
      !(
        context.requestState === DriverRequestState.Pending || context.assigned
      ) ||
      context.deliveryStatus === DeliveryStatus.Cancelled ||
      context.deliveryStatus === DeliveryStatus.Completed
    ) {
      await this.emailOutcomeService.markSuppressed(dispatchId, claimAttempt);

      return;
    }

    try {
      await sendDriverRequestMail(context.email, {
        organizationName: context.organizationName,
        loadNumber: context.loadNumber,
        requestUrl: driverRequestUrl(context.requestId),
        assigned: context.assigned,
      });

      await this.emailOutcomeService.markSent(dispatchId, claimAttempt);
    } catch (error) {
      const attempts = job.opts.attempts ?? DRIVER_REQUEST_EMAIL_ATTEMPTS;

      if (job.attemptsMade + 1 >= attempts) {
        const summary = toSafeFailureSummary(error);

        await this.emailOutcomeService.markFailed(
          dispatchId,
          summary,
          claimAttempt
        );

        this.logger.warn(
          `Driver request dispatch ${dispatchId} failed: ${summary}`
        );
      } else {
        await this.emailDispatchRepository.releaseForRetry(
          dispatchId,
          claimAttempt
        );
      }

      throw error;
    }
  }
}

/** Deep link into the driver app, which opens the request by id. */
function driverRequestUrl(requestId: string) {
  return new URL(requestId, env.DRIVER_REQUEST_URL_BASE).toString();
}

function toSafeFailureSummary(cause: unknown) {
  const name = cause instanceof Error ? cause.name : "Error";

  return `${name}: email delivery failed`.slice(0, FAILURE_SUMMARY_MAX_LENGTH);
}
