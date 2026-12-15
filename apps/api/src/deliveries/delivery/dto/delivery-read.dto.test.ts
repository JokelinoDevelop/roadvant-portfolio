import { describe, expect, it } from "vitest";

import { deliveryListItemSchema } from "./delivery-list.dto";
import { deliveryDetailResponseSchema } from "./delivery-read.dto";

describe("delivery response schemas", () => {
  it("rejects unknown request states and email statuses in detail responses", () => {
    const currentRequestSchema =
      deliveryDetailResponseSchema.shape.currentRequest;

    expect(
      currentRequestSchema.safeParse({
        email: "driver@example.com",
        emailStatus: "sent",
        id: "a6fd7b91-87a3-4f37-80e0-f0bf447c4692",
        state: "unknown",
      }).success
    ).toBeFalsy();

    expect(
      currentRequestSchema.safeParse({
        email: "driver@example.com",
        emailStatus: "unknown",
        id: "a6fd7b91-87a3-4f37-80e0-f0bf447c4692",
        state: "pending",
      }).success
    ).toBeFalsy();
  });

  it("rejects unknown request states in list responses", () => {
    expect(
      deliveryListItemSchema.shape.currentRequest.safeParse({
        email: "driver@example.com",
        id: "a6fd7b91-87a3-4f37-80e0-f0bf447c4692",
        state: "unknown",
      }).success
    ).toBeFalsy();
  });

  it("rejects unknown allowed actions in detail responses", () => {
    expect(
      deliveryDetailResponseSchema.shape.allowedActions.safeParse([
        "unlisted_action",
      ]).success
    ).toBeFalsy();
  });

  it("accepts stop progress in detail response actions", () => {
    expect(
      deliveryDetailResponseSchema.shape.allowedActions.safeParse([
        "record_stop_progress",
      ]).success
    ).toBeTruthy();
  });
});
