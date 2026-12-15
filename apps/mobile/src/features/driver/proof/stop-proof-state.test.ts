// @vitest-environment node
import { describe, expect, it } from "vitest";

import { describeStopUploads } from "./stop-proof-state";

const noFiles = {
  pending: 0,
  uploading: 0,
  failed: 0,
  uploaded: 0,
  rejected: 0,
};

describe(describeStopUploads, () => {
  it("counts photos, not the saved details, once everything is uploaded", () => {
    expect(
      describeStopUploads({
        fileCounts: { ...noFiles, uploaded: 1 },
        recordStatus: "uploaded",
      })
    ).toBe("1 uploaded");
  });

  it("names details that have not reached the server", () => {
    expect(
      describeStopUploads({
        fileCounts: { ...noFiles, uploaded: 2 },
        recordStatus: "failed",
      })
    ).toBe("2 uploaded · details retrying");
  });

  it("reports details saved without any files", () => {
    expect(
      describeStopUploads({ fileCounts: noFiles, recordStatus: "uploaded" })
    ).toBe("Details uploaded");
  });
});
