import { describe, expect, it } from "vitest";

import { selectSmsSender } from "./select-sms-sender";

describe(selectSmsSender, () => {
  it("keeps phone verification off in production by default", () => {
    expect(
      selectSmsSender({ nodeEnv: "production", provider: undefined })
    ).toBeNull();
  });

  it("logs codes in development by default", () => {
    expect(
      selectSmsSender({ nodeEnv: "development", provider: undefined })
    ).not.toBeNull();
  });

  it("honours an explicit off outside production", () => {
    expect(
      selectSmsSender({ nodeEnv: "development", provider: "off" })
    ).toBeNull();
  });

  it("refuses to log codes in production", () => {
    expect(() =>
      selectSmsSender({ nodeEnv: "production", provider: "log" })
    ).toThrow(/production logs/u);
  });
});
