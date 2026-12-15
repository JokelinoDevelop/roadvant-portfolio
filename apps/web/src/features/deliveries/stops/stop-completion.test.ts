import { describe, expect, it } from "vitest";

import { isStopComplete } from "./stop-format";

describe("stop completion", () => {
  it("counts a departure without arrival consistently with the API", () => {
    expect(isStopComplete({ arrivedAt: null, departedAt: null })).toBeFalsy();

    expect(
      isStopComplete({ arrivedAt: null, departedAt: "2026-09-24T08:00:00Z" })
    ).toBeTruthy();
  });

  it("treats a recorded departure as complete", () => {
    expect(
      isStopComplete({
        arrivedAt: "2026-09-24T07:00:00Z",
        departedAt: "2026-09-24T08:00:00Z",
      })
    ).toBeTruthy();
  });

  it("requires a departure on the final stop too", () => {
    const arrived = { arrivedAt: "2026-09-24T07:00:00Z", departedAt: null };
    expect(isStopComplete(arrived)).toBeFalsy();
  });
});
