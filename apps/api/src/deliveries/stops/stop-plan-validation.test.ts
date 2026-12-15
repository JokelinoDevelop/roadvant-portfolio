import { describe, expect, it } from "vitest";

import { validateStopPlanInput } from "./stop-plan-validation";

describe("stop plan validation", () => {
  it("rejects duplicate stop IDs and invalid time zones before persistence", () => {
    const stop = { id: "stop-1", type: "pickup" as const, timeZone: "UTC" };
    expect(() => validateStopPlanInput([stop, stop])).toThrow("duplicate");

    expect(() =>
      validateStopPlanInput([{ type: "pickup", timeZone: "Mars/Olympus" }])
    ).toThrow("time zone");
  });
});
