import type { Job } from "bullmq";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { mock } from "vitest-mock-extended";

import { AuthEmailProcessor } from "./auth-email.processor";
import type { AuthEmailJob } from "./auth-email.queue";
import type { AuthEmailRepository } from "./auth-email.repository";

vi.mock(import("@/core/queue/queue.connection"), () => ({
  queueConnection: { host: "127.0.0.1", password: "test-password", port: 6379 },
}));

const sendOtpMail = vi.fn<typeof import("@roadvant/email").sendOtpMail>();

const sendResetPasswordMail =
  vi.fn<typeof import("@roadvant/email").sendResetPasswordMail>();

const sendOrganizationInvitationMail =
  vi.fn<typeof import("@roadvant/email").sendOrganizationInvitationMail>();

vi.mock(import("@roadvant/email"), () => ({
  sendOrganizationInvitationMail: (
    ...args: Parameters<typeof sendOrganizationInvitationMail>
  ) => sendOrganizationInvitationMail(...args),
  sendOtpMail: (...args: Parameters<typeof sendOtpMail>) =>
    sendOtpMail(...args),
  sendResetPasswordMail: (...args: Parameters<typeof sendResetPasswordMail>) =>
    sendResetPasswordMail(...args),
}));

function job(data: AuthEmailJob): Job<AuthEmailJob> {
  // SAFETY: The processor reads only Job.data in these isolated tests.
  return { data } as Job<AuthEmailJob>;
}

describe(AuthEmailProcessor, () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("sends the original OTP when its verification record remains valid", async () => {
    sendOtpMail.mockResolvedValueOnce({
      accepted: [],
      rejected: [],
      pending: [],
      envelope: { from: "", to: [] },
      messageId: "",
      response: "",
    });

    const repository = mock<AuthEmailRepository>();

    repository.findOtpExpiry.mockResolvedValueOnce({
      expiresAt: new Date(Date.now() + 60_000),
    });

    const processor = new AuthEmailProcessor(repository);

    const queued = job({
      kind: "otp",
      to: "user@example.test",
      otp: "123456",
      purpose: "sign-in",
      verificationType: "sign-in",
      expiresAt: Date.now() + 60_000,
    });

    await processor.process(queued);

    expect(sendOtpMail).toHaveBeenCalledWith(
      "user@example.test",
      "123456",
      "sign-in"
    );
  });

  it("skips an expired reset link", async () => {
    const repository = mock<AuthEmailRepository>();
    const processor = new AuthEmailProcessor(repository);

    const queued = job({
      kind: "reset-password",
      to: "user@example.test",
      url: "https://example.test/reset/secret",
      token: "secret",
      expiresAt: Date.now() - 1,
    });

    await processor.process(queued);

    expect(sendResetPasswordMail).not.toHaveBeenCalled();
  });

  it("sends the original reset URL when its token remains valid", async () => {
    const repository = mock<AuthEmailRepository>();

    repository.findResetPasswordExpiry.mockResolvedValueOnce({
      expiresAt: new Date(Date.now() + 60_000),
    });

    const processor = new AuthEmailProcessor(repository);

    await processor.process(
      job({
        kind: "reset-password",
        to: "user@example.test",
        url: "https://example.test/reset/secret",
        token: "secret",
        expiresAt: Date.now() + 60_000,
      })
    );

    expect(sendResetPasswordMail).toHaveBeenCalledExactlyOnceWith(
      "user@example.test",
      "https://example.test/reset/secret"
    );

    expect(sendOtpMail).not.toHaveBeenCalled();
  });

  it("redacts reset email failures before BullMQ records them", async () => {
    sendResetPasswordMail.mockRejectedValueOnce(
      new Error("SMTP failed for https://example.test/reset/secret")
    );

    const repository = mock<AuthEmailRepository>();

    repository.findResetPasswordExpiry.mockResolvedValueOnce({
      expiresAt: new Date(Date.now() + 60_000),
    });

    const processor = new AuthEmailProcessor(repository);

    await expect(
      processor.process(
        job({
          kind: "reset-password",
          to: "user@example.test",
          url: "https://example.test/reset/secret",
          token: "secret",
          expiresAt: Date.now() + 60_000,
        })
      )
    ).rejects.toThrow("Auth email delivery failed");
  });

  it("redacts SMTP errors before BullMQ records a failure", async () => {
    sendOtpMail.mockRejectedValueOnce(new Error("smtp failed for 123456"));
    const repository = mock<AuthEmailRepository>();

    repository.findOtpExpiry.mockResolvedValueOnce({
      expiresAt: new Date(Date.now() + 60_000),
    });

    const processor = new AuthEmailProcessor(repository);

    const queued = job({
      kind: "otp",
      to: "user@example.test",
      otp: "123456",
      purpose: "forget-password",
      verificationType: "forget-password",
      expiresAt: Date.now() + 60_000,
    });

    await expect(processor.process(queued)).rejects.toThrow(
      "Auth email delivery failed"
    );
  });

  it("skips an OTP replaced by a later resend", async () => {
    const repository = mock<AuthEmailRepository>();
    const processor = new AuthEmailProcessor(repository);

    const queued = job({
      kind: "otp",
      to: "user@example.test",
      otp: "123456",
      purpose: "sign-in",
      verificationType: "sign-in",
      expiresAt: Date.now() + 60_000,
    });

    await processor.process(queued);

    expect(sendOtpMail).not.toHaveBeenCalled();
  });

  it("skips a reset link after its token was consumed", async () => {
    const repository = mock<AuthEmailRepository>();
    const processor = new AuthEmailProcessor(repository);

    const queued = job({
      kind: "reset-password",
      to: "user@example.test",
      url: "https://example.test/reset/secret",
      token: "secret",
      expiresAt: Date.now() + 60_000,
    });

    await processor.process(queued);

    expect(sendResetPasswordMail).not.toHaveBeenCalled();
  });

  describe("invitation", () => {
    const invitation = job({
      kind: "invitation",
      to: "invitee@example.test",
      invitationId: "8d2c6a52-3b7e-4b8e-9a4f-0f8f6f1d2c11",
      invitationUrl:
        "https://app.example.test/accept-invitation?invitationId=1",
      inviterName: "Olivia Bennett",
      organizationName: "Northstar Logistics",
      expiresAt: Date.now() + 60_000,
    });

    it("sends while the invitation is still pending", async () => {
      const repository = mock<AuthEmailRepository>();

      repository.findPendingInvitationExpiry.mockResolvedValueOnce({
        expiresAt: new Date(Date.now() + 60_000),
      });

      await new AuthEmailProcessor(repository).process(invitation);

      expect(sendOrganizationInvitationMail).toHaveBeenCalledWith(
        "invitee@example.test",
        {
          invitationUrl:
            "https://app.example.test/accept-invitation?invitationId=1",
          inviterName: "Olivia Bennett",
          organizationName: "Northstar Logistics",
        }
      );
    });

    it("skips an invitation that was accepted or cancelled before the retry", async () => {
      // An unstubbed lookup finds no pending invitation.
      const repository = mock<AuthEmailRepository>();

      await new AuthEmailProcessor(repository).process(invitation);

      expect(sendOrganizationInvitationMail).not.toHaveBeenCalled();
    });
  });
});
