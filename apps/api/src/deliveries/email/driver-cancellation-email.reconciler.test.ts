import { Logger } from "@nestjs/common";
import type { Queue } from "bullmq";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { mock } from "vitest-mock-extended";

import { DriverCancellationEmailOutcomeService } from "./driver-cancellation-email-outcome.service";
import { DriverCancellationEmailQueue } from "./driver-cancellation-email.queue";
import { DriverCancellationEmailReconciler } from "./driver-cancellation-email.reconciler";
import { DriverCancellationEmailRepository } from "./driver-cancellation-email.repository";

describe("cancellation email reconciliation diagnostics", () => {
  const emails = mock<DriverCancellationEmailRepository>();
  const queue = mock<DriverCancellationEmailQueue>();
  const outcomes = mock<DriverCancellationEmailOutcomeService>();

  const reconciler = new DriverCancellationEmailReconciler(
    mock<Queue>(),
    emails,
    queue,
    outcomes
  );

  beforeEach(() => {
    vi.resetAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("identifies failed enqueueing without exposing raw errors and continues other intents", async () => {
    const warn = vi.spyOn(Logger.prototype, "warn");

    emails.findRecoverable.mockResolvedValue([
      { requestId: "failed-request", attemptCount: 0 },
      { requestId: "next-request", attemptCount: 0 },
    ]);

    queue.enqueue.mockRejectedValueOnce(
      Object.assign(new Error("redis://secret@host"), {
        code: "ECONNREFUSED",
        name: "Sensitive credentials",
      })
    );

    await reconciler.runOnce();

    expect(warn).toHaveBeenCalledWith({
      message: "Cancellation email reconciliation could not dispatch an intent",
      requestId: "failed-request",
      operation: "queue_enqueue",
      failureCode: "ECONNREFUSED",
    });

    expect(queue.enqueue).toHaveBeenCalledWith("next-request", 0);
    expect(JSON.stringify(warn.mock.calls)).not.toMatch(/secret|credentials/u);
  });

  it("identifies failed outcome persistence and excludes unrecognized error content", async () => {
    const warn = vi.spyOn(Logger.prototype, "warn");

    emails.findRecoverable.mockResolvedValue([
      { requestId: "expired-request", attemptCount: 3 },
    ]);

    outcomes.finishRecovery.mockRejectedValue(
      Object.assign(new Error("database password"), { code: "private-query" })
    );

    await reconciler.runOnce();

    expect(warn).toHaveBeenCalledWith({
      message: "Cancellation email reconciliation could not dispatch an intent",
      requestId: "expired-request",
      operation: "outcome_persistence",
      failureCode: "unclassified",
    });

    expect(JSON.stringify(warn.mock.calls)).not.toMatch(
      /password|private-query/u
    );
  });

  it("sanitizes database scan failures without losing the recovery phase", async () => {
    const errorLog = vi.spyOn(Logger.prototype, "error");

    emails.findRecoverable.mockRejectedValue(
      Object.assign(new Error("private connection string"), { code: "53300" })
    );

    await reconciler.runOnce();

    expect(errorLog).toHaveBeenCalledWith({
      message: "Cancellation email reconciliation failed",
      operation: "find_recoverable",
      failureCode: "53300",
    });

    expect(JSON.stringify(errorLog.mock.calls)).not.toContain(
      "private connection"
    );
  });
});
