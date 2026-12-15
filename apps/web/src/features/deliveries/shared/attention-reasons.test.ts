import { describe, expect, it } from "vitest";

import { describeAttentionReason } from "./attention-reasons";

describe(describeAttentionReason, () => {
  it("adds how long a running-late truck has been stopped", () => {
    const display = describeAttentionReason(
      { kind: "running_late", minutesLate: 30 },
      { stoppedMinutes: 40, driverAnswer: null }
    );

    expect(display.label).toBe("Running late 30 m, stopped 40 m");
  });

  it("adds the driver's check-in answer to a silent load", () => {
    const display = describeAttentionReason(
      { kind: "no_location", minutesSinceLocation: 20 },
      {
        stoppedMinutes: null,
        driverAnswer: {
          id: "8d5f5a52-3d3e-4b6e-9f6f-1e2a3b4c5d6e",
          trigger: "no_location",
          state: "answered",
          requestedAt: "2026-11-18T11:40:00.000Z",
          expiresAt: "2026-11-18T11:50:00.000Z",
          answeredAt: "2026-11-18T11:45:00.000Z",
          answer: "stopped_break",
          delayMinutes: 30,
          note: null,
        },
      }
    );

    expect(display.label).toBe("No location 20 m · driver: on a break");
    expect(display.explanation).toContain("on a break, about 30 min late");
  });

  it("leaves other reasons alone while the truck is stopped", () => {
    const display = describeAttentionReason(
      { kind: "no_location", minutesSinceLocation: 20 },
      { stoppedMinutes: 40, driverAnswer: null }
    );

    expect(display.label).not.toContain("stopped");
  });
});
