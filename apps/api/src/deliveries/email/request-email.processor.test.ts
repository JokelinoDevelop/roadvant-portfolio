import { sendDriverRequestMail } from "@roadvant/email";
import type { Job } from "bullmq";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { mock } from "vitest-mock-extended";

import type { IEnv } from "@/env";

import { RequestEmailOutcomeService } from "./request-email-outcome.service";
import { RequestEmailProcessor } from "./request-email.processor";
import { RequestEmailReconciler } from "./request-email.reconciler";
import { RequestEmailDispatchRepository } from "./request-email.repository";

vi.mock(import("@/env"), async () => {
  const { mock: mockEnv } = await import("vitest-mock-extended");

  return {
    env: mockEnv<IEnv>({ DRIVER_REQUEST_URL_BASE: "https://app.test/" }),
  };
});

vi.mock(import("@roadvant/email"), async (importOriginal) => {
  const actual = await importOriginal();

  return {
    ...actual,
    sendDriverRequestMail: vi.fn<typeof actual.sendDriverRequestMail>(),
  };
});

function createJob(attemptsMade = 0) {
  return mock<Job<{ dispatchId: string }>>({
    data: { dispatchId: "dispatch-1" },
    attemptsMade,
    opts: { attempts: 3 },
  });
}

function createDependencies() {
  const emailDispatchRepository = mock<RequestEmailDispatchRepository>();
  const emailOutcomeService = mock<RequestEmailOutcomeService>();

  emailDispatchRepository.claim.mockResolvedValue(1);

  emailDispatchRepository.getContext.mockResolvedValue({
    email: "driver@example.com",
    requestId: "request-42",
    requestState: "pending",
    assigned: false,
    deliveryStatus: "awaiting_driver",
    loadNumber: "LOAD-42",
    organizationName: "Northstar Logistics",
  });

  return { emailDispatchRepository, emailOutcomeService };
}

describe(RequestEmailProcessor, () => {
  beforeEach(() => vi.resetAllMocks());

  it("sends the persisted request context and marks the dispatch sent", async () => {
    const { emailDispatchRepository, emailOutcomeService } =
      createDependencies();

    const processor = new RequestEmailProcessor(
      emailDispatchRepository,
      emailOutcomeService,
      mock<RequestEmailReconciler>()
    );

    await processor.process(createJob());

    expect(sendDriverRequestMail).toHaveBeenCalledWith("driver@example.com", {
      organizationName: "Northstar Logistics",
      loadNumber: "LOAD-42",
      requestUrl: "https://app.test/request-42",
      assigned: false,
    });

    expect(emailOutcomeService.markSent).toHaveBeenCalledWith("dispatch-1", 1);
  });

  it("tells a directly assigned driver, whose request is accepted from the start", async () => {
    const { emailDispatchRepository, emailOutcomeService } =
      createDependencies();

    emailDispatchRepository.getContext.mockResolvedValue({
      email: "driver@example.com",
      requestId: "request-42",
      requestState: "accepted",
      assigned: true,
      deliveryStatus: "active",
      loadNumber: "LOAD-42",
      organizationName: "Northstar Logistics",
    });

    await new RequestEmailProcessor(
      emailDispatchRepository,
      emailOutcomeService,
      mock<RequestEmailReconciler>()
    ).process(createJob());

    expect(sendDriverRequestMail).toHaveBeenCalledWith(
      "driver@example.com",
      expect.objectContaining({ assigned: true })
    );

    expect(emailOutcomeService.markSuppressed).not.toHaveBeenCalled();
  });

  it("suppresses a revoked request before sending", async () => {
    const { emailDispatchRepository, emailOutcomeService } =
      createDependencies();

    emailDispatchRepository.getContext.mockResolvedValue({
      email: "driver@example.com",
      requestId: "request-42",
      requestState: "revoked",
      assigned: false,
      deliveryStatus: "awaiting_driver",
      loadNumber: "LOAD-42",
      organizationName: "Northstar Logistics",
    });

    await new RequestEmailProcessor(
      emailDispatchRepository,
      emailOutcomeService,
      mock<RequestEmailReconciler>()
    ).process(createJob());

    expect(emailOutcomeService.markSuppressed).toHaveBeenCalledWith(
      "dispatch-1",
      1
    );

    expect(sendDriverRequestMail).not.toHaveBeenCalled();
  });

  it("releases an SMTP failure for retry and retains final failure", async () => {
    const { emailDispatchRepository, emailOutcomeService } =
      createDependencies();

    const processor = new RequestEmailProcessor(
      emailDispatchRepository,
      emailOutcomeService,
      mock<RequestEmailReconciler>()
    );

    vi.mocked(sendDriverRequestMail).mockRejectedValue(
      new Error("SMTP unavailable")
    );

    emailDispatchRepository.claim
      .mockResolvedValueOnce(3)
      .mockResolvedValueOnce(4);

    await expect(processor.process(createJob())).rejects.toThrow(
      "SMTP unavailable"
    );

    expect(emailDispatchRepository.releaseForRetry).toHaveBeenCalledWith(
      "dispatch-1",
      3
    );

    expect(emailOutcomeService.markFailed).not.toHaveBeenCalled();

    await expect(processor.process(createJob(2))).rejects.toThrow(
      "SMTP unavailable"
    );

    expect(emailOutcomeService.markFailed).toHaveBeenCalledWith(
      "dispatch-1",
      "Error: email delivery failed",
      4
    );
  });
});
