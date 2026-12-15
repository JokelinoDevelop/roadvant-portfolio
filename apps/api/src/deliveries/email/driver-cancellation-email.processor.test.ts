import { sendDriverCancellationMail } from "@roadvant/email";
import type { Job } from "bullmq";
import { beforeEach, vi, describe, expect, it } from "vitest";
import { mock } from "vitest-mock-extended";

import type { IEnv } from "@/env";

import { DriverCancellationEmailOutcomeService } from "./driver-cancellation-email-outcome.service";
import { DriverCancellationEmailProcessor } from "./driver-cancellation-email.processor";
import { DriverCancellationEmailReconciler } from "./driver-cancellation-email.reconciler";
import { DriverCancellationEmailRepository } from "./driver-cancellation-email.repository";

vi.mock(import("@/env"), async () => {
  const { mock: mockEnv } = await import("vitest-mock-extended");

  return { env: mockEnv<IEnv>({ WEB_APP_URL: "https://app.example.test" }) };
});

vi.mock(import("@roadvant/email"), () => ({
  sendDriverCancellationMail: vi.fn<typeof sendDriverCancellationMail>(),
}));

describe("cancellation mail processor", () => {
  const repository = mock<DriverCancellationEmailRepository>();
  const outcomes = mock<DriverCancellationEmailOutcomeService>();

  const processor = new DriverCancellationEmailProcessor(
    repository,
    outcomes,
    mock<DriverCancellationEmailReconciler>()
  );

  const job = mock<Job<{ requestId: string }>>({
    data: { requestId: "request" },
  });

  beforeEach(() => {
    vi.resetAllMocks();
    repository.claim.mockResolvedValue(1);

    repository.getContext.mockResolvedValue({
      email: "broker@example.test",
      driverName: "Driver",
      driverEmail: "driver@example.test",
      loadNumber: "LOAD-1",
      deliveryId: "delivery",
      cancelledAt: new Date("2026-10-30T12:00:00Z"),
    });
  });

  it("does not send or finish an intent already claimed by another worker", async () => {
    repository.claim.mockResolvedValue(null);
    await processor.process(job);
    expect(sendDriverCancellationMail).not.toHaveBeenCalled();
    expect(outcomes.markSent).not.toHaveBeenCalled();
  });

  it("uses the persistent budget even for a fresh queue job", async () => {
    repository.claim.mockResolvedValue(3);

    vi.mocked(sendDriverCancellationMail).mockRejectedValue(
      new Error("SMTP secret")
    );

    await processor.process(job);

    expect(outcomes.markFailed).toHaveBeenCalledWith(
      "request",
      3,
      "Email delivery failed after 3 attempts"
    );

    expect(repository.releaseForRetry).not.toHaveBeenCalled();
    expect(outcomes.markSent).not.toHaveBeenCalled();
  });

  it("releases a failed SMTP attempt for durable retry without reporting success", async () => {
    vi.mocked(sendDriverCancellationMail).mockRejectedValue(
      new Error("SMTP offline")
    );

    await processor.process(job);
    expect(repository.releaseForRetry).toHaveBeenCalledWith("request", 1);
    expect(outcomes.markSent).not.toHaveBeenCalled();
  });
});
