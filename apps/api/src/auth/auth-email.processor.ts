import { Processor } from "@nestjs/bullmq";
import { Injectable, Logger } from "@nestjs/common";
import {
  sendOrganizationInvitationMail,
  sendOtpMail,
  sendResetPasswordMail,
} from "@roadvant/email";
import type { Job } from "bullmq";

import { LoggedWorkerHost } from "@/core/queue/logged-worker-host";
import { queueConnection } from "@/core/queue/queue.connection";

import { AUTH_EMAIL_QUEUE } from "./auth-email.queue";
import type { AuthEmailJob } from "./auth-email.queue";
import { AuthEmailRepository } from "./auth-email.repository";

// Workers keep reconnecting; only the HTTP producer uses fail-fast Redis settings.
// 5: sign-in codes must not wait behind each other on a slow SMTP server.
@Processor(AUTH_EMAIL_QUEUE, { concurrency: 5, connection: queueConnection })
@Injectable()
export class AuthEmailProcessor extends LoggedWorkerHost {
  private readonly logger = new Logger(AuthEmailProcessor.name);

  constructor(private readonly repository: AuthEmailRepository) {
    super();
  }

  async process(job: Job<AuthEmailJob>) {
    if (Date.now() >= job.data.expiresAt) {
      return;
    }

    try {
      switch (job.data.kind) {
        case "otp": {
          return await this.processOtp(job.data);
        }

        case "reset-password": {
          return await this.processResetPassword(job.data);
        }

        case "invitation": {
          return await this.processInvitation(job.data);
        }

        default: {
          throw new Error("Unsupported auth email job");
        }
      }
    } catch {
      // BullMQ persists thrown messages. Never let SMTP errors expose a code or URL.
      this.logger.warn(`Auth ${job.data.kind} email delivery failed`);

      throw new Error("Auth email delivery failed");
    }
  }

  private async processOtp(data: Extract<AuthEmailJob, { kind: "otp" }>) {
    const verification = await this.repository.findOtpExpiry(
      data.to,
      data.otp,
      data.verificationType
    );

    if (!verification || Date.now() >= verification.expiresAt.getTime()) {
      return;
    }

    await sendOtpMail(data.to, data.otp, data.purpose);
  }

  private async processResetPassword(
    data: Extract<AuthEmailJob, { kind: "reset-password" }>
  ) {
    const verification = await this.repository.findResetPasswordExpiry(
      data.token
    );

    if (!verification || Date.now() >= verification.expiresAt.getTime()) {
      return;
    }

    await sendResetPasswordMail(data.to, data.url);
  }

  /** Skipped once the invitation is accepted, cancelled or expired. */
  private async processInvitation(
    data: Extract<AuthEmailJob, { kind: "invitation" }>
  ) {
    const invitation = await this.repository.findPendingInvitationExpiry(
      data.invitationId
    );

    if (!invitation || Date.now() >= invitation.expiresAt.getTime()) {
      return;
    }

    await sendOrganizationInvitationMail(data.to, {
      invitationUrl: data.invitationUrl,
      inviterName: data.inviterName,
      organizationName: data.organizationName,
    });
  }
}
