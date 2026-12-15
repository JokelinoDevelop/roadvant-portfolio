import { UnrecoverableError } from "bullmq";
import type { Job } from "bullmq";
import { describe, expect, it } from "vitest";
import { mock } from "vitest-mock-extended";

import { isExhausted } from "./logged-worker-host";

function jobAfter(attemptsMade: number, attempts?: number) {
  return mock<Job>({ attemptsMade, opts: { attempts } });
}

describe(isExhausted, () => {
  it("is false while BullMQ will retry, so retries are not logged as failures", () => {
    expect(isExhausted(jobAfter(1, 3), new Error("timeout"))).toBeFalsy();
    expect(isExhausted(jobAfter(2, 3), new Error("timeout"))).toBeFalsy();
  });

  it("is true on the last attempt", () => {
    expect(isExhausted(jobAfter(3, 3), new Error("timeout"))).toBeTruthy();
  });

  it("treats a job without attempts as a single attempt", () => {
    expect(isExhausted(jobAfter(1), new Error("timeout"))).toBeTruthy();
  });

  it("is true for an unrecoverable error before the attempts run out", () => {
    expect(
      isExhausted(jobAfter(1, 3), new UnrecoverableError("rejected"))
    ).toBeTruthy();
  });
});
