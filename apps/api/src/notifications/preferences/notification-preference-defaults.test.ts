import { describe, expect, it } from "vitest";

import { effectiveChoice } from "./notification-preference-defaults";

describe(effectiveChoice, () => {
  it("emails the kinds that need action and only shows the rest by default", () => {
    expect(effectiveChoice("request_declined", null)).toStrictEqual({
      inApp: true,
      email: true,
    });

    expect(effectiveChoice("stop_arrived", null)).toStrictEqual({
      inApp: true,
      email: false,
    });
  });

  it("never emails a kind muted in the inbox", () => {
    expect(
      effectiveChoice("running_late", { inApp: false, email: true })
    ).toStrictEqual({ inApp: false, email: false });
  });
});
