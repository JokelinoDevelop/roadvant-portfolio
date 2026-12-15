import { InjectQueue } from "@nestjs/bullmq";
import { Injectable, Logger } from "@nestjs/common";
import type { sendOtpMail } from "@roadvant/email";
import type { Queue } from "bullmq";

import { AuthEmailRepository } from "./auth-email.repository";

export const AUTH_EMAIL_QUEUE = "auth-email";

type OtpPurpose = Parameters<typeof sendOtpMail>[2];

export type AuthEmailJob =
  | {
      kind: "otp";
      to: string;
      otp: string;
      purpose: OtpPurpose;
      verificationType: string;
      expiresAt: number;
    }
  | {
      kind: "reset-password";
      to: string;
      url: string;
      token: string;
      expiresAt: number;
    }
  | {
      kind: "invitation";
      to: string;
      invitationId: string;
      invitationUrl: string;
      inviterName: string;
      organizationName: string;
      expiresAt: number;
    };

export type InvitationEmail = Omit<
  Extract<AuthEmailJob, { kind: "invitation" }>,
  "kind"
>;

@Injectable()
export class AuthEmailQueue {
  private readonly logger = new Logger(AuthEmailQueue.name);

  constructor(
    @InjectQueue(AUTH_EMAIL_QUEUE)
    private readonly queue: Queue<AuthEmailJob>,
    private readonly repository: AuthEmailRepository
  ) {}

  async enqueueOtp(
    to: string,
    otp: string,
    purpose: OtpPurpose,
    verificationType: string
  ) {
    const verification = await this.repository.findOtpExpiry(
      to,
      otp,
      verificationType
    );

    if (!verification || verification.expiresAt.getTime() <= Date.now()) {
      return;
    }

    await this.add({
      kind: "otp",
      to,
      otp,
      purpose,
      verificationType,
      expiresAt: verification.expiresAt.getTime(),
    });
  }

  async enqueueResetPassword(to: string, url: string, token: string) {
    const verification = await this.repository.findResetPasswordExpiry(token);

    if (!verification || verification.expiresAt.getTime() <= Date.now()) {
      return;
    }

    await this.add({
      kind: "reset-password",
      to,
      url,
      token,
      expiresAt: verification.expiresAt.getTime(),
    });
  }

  /**
   * Better Auth has already stored the invitation, so the email is retried in
   * the background instead of failing the request that created it.
   */
  async enqueueInvitation(invitation: InvitationEmail) {
    if (invitation.expiresAt <= Date.now()) {
      return;
    }

    await this.add({ kind: "invitation", ...invitation });
  }

  private async add(data: AuthEmailJob) {
    try {
      await this.queue.add(`send-${data.kind}`, data, {
        attempts: 3,
        backoff: { type: "exponential", delay: 30_000 },
        removeOnComplete: true,
        removeOnFail: true,
      });
    } catch {
      this.logger.error("Auth email enqueue failed");

      throw new Error("Auth email enqueue failed");
    }
  }
}
