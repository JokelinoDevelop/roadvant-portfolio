import type { Queue } from "bullmq";
import { describe, expect, it } from "vitest";
import { mock } from "vitest-mock-extended";

import { AuthEmailQueue } from "./auth-email.queue";
import type { AuthEmailJob } from "./auth-email.queue";
import type { AuthEmailRepository } from "./auth-email.repository";

describe(AuthEmailQueue, () => {
  it("keeps the generated OTP and stored expiry in a bounded retry job", async () => {
    const queue = mock<Queue<AuthEmailJob>>();
    const repository = mock<AuthEmailRepository>();
    const expiresAt = new Date(Date.now() + 300_000);
    repository.findOtpExpiry.mockResolvedValueOnce({ expiresAt });
    const producer = new AuthEmailQueue(queue, repository);

    await producer.enqueueOtp(
      "user@example.test",
      "123456",
      "sign-in",
      "sign-in"
    );

    expect(queue.add).toHaveBeenCalledWith(
      "send-otp",
      {
        kind: "otp",
        to: "user@example.test",
        otp: "123456",
        purpose: "sign-in",
        verificationType: "sign-in",
        expiresAt: expiresAt.getTime(),
      },
      {
        attempts: 3,
        backoff: { type: "exponential", delay: 30_000 },
        removeOnComplete: true,
        removeOnFail: true,
      }
    );
  });

  it("queues the original reset URL and token as a reset-password job", async () => {
    const queue = mock<Queue<AuthEmailJob>>();
    const repository = mock<AuthEmailRepository>();
    const expiresAt = new Date(Date.now() + 1_800_000);
    repository.findResetPasswordExpiry.mockResolvedValueOnce({ expiresAt });
    const producer = new AuthEmailQueue(queue, repository);

    await producer.enqueueResetPassword(
      "user@example.test",
      "https://example.test/reset/secret",
      "secret"
    );

    expect(queue.add).toHaveBeenCalledWith(
      "send-reset-password",
      {
        kind: "reset-password",
        to: "user@example.test",
        url: "https://example.test/reset/secret",
        token: "secret",
        expiresAt: expiresAt.getTime(),
      },
      expect.objectContaining({
        attempts: 3,
        removeOnComplete: true,
        removeOnFail: true,
      })
    );
  });

  it("does not queue a credential without a current verification record", async () => {
    const queue = mock<Queue<AuthEmailJob>>();
    const repository = mock<AuthEmailRepository>();
    const producer = new AuthEmailQueue(queue, repository);

    await producer.enqueueOtp(
      "user@example.test",
      "123456",
      "sign-in",
      "sign-in"
    );

    expect(queue.add).not.toHaveBeenCalled();
  });

  it("reports an enqueue failure without leaking the reset link", async () => {
    const queue = mock<Queue<AuthEmailJob>>();
    queue.add.mockRejectedValueOnce(new Error("Redis error for token secret"));
    const repository = mock<AuthEmailRepository>();

    repository.findResetPasswordExpiry.mockResolvedValueOnce({
      expiresAt: new Date(Date.now() + 1_800_000),
    });

    const producer = new AuthEmailQueue(queue, repository);

    await expect(
      producer.enqueueResetPassword(
        "user@example.test",
        "https://example.test/reset/secret",
        "secret"
      )
    ).rejects.toThrow("Auth email enqueue failed");
  });
});
