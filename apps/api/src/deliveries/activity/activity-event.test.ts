import { describe, expect, it } from "vitest";

import {
  dispatchActivityId,
  milestoneActivityId,
  requestActivityId,
  stopLabelFor,
} from "./activity-event";

describe("activity event helpers", () => {
  it("builds deterministic IDs for every activity source", () => {
    expect(requestActivityId("request-1", "revoked")).toBe(
      "request:request-1:revoked"
    );

    expect(dispatchActivityId("dispatch-1", "queued")).toBe(
      "dispatch:dispatch-1:queued"
    );

    expect(milestoneActivityId("history-1")).toBe("milestone:history-1");
  });

  it("uses the location name or a stable one-based fallback label", () => {
    expect(stopLabelFor({ locationName: "Warehouse", position: 0 })).toBe(
      "Warehouse"
    );

    expect(stopLabelFor({ locationName: null, position: 2 })).toBe("Stop 3");
  });
});
