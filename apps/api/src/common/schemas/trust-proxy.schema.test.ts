import { describe, expect, it } from "vitest";

import { trustProxySchema } from "./trust-proxy.schema";

describe("TRUST_PROXY parsing", () => {
  it.each([
    ["false", false],
    ["2", 2],
    ["loopback", ["loopback"]],
    [" loopback , 10.0.0.0/8 ,, ", ["loopback", "10.0.0.0/8"]],
  ])("reads %j", (value, expected) => {
    expect(trustProxySchema.parse(value)).toStrictEqual(expected);
  });

  it("refuses true, which would trust any client's X-Forwarded-For", () => {
    expect(trustProxySchema.safeParse("true").success).toBeFalsy();
  });

  it("refuses a list with no addresses", () => {
    expect(trustProxySchema.safeParse(" , ").success).toBeFalsy();
  });
});
