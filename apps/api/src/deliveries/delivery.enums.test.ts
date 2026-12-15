import { describe, expect, it } from "vitest";

import {
  deliveryStatus,
  deliveryStopType,
  driverRequestState,
  requestEmailDispatchStatus,
  stopMilestoneType,
} from "@/core/database/schemas";
import { driverActionResponseSchema } from "@/driver/requests/dto/driver-action.dto";

import { activityDetailsSchema } from "./activity/activity.schema";
import { activityEventSchema } from "./activity/dto/activity.dto";
import {
  DeliveryStatus,
  DeliveryStopType,
  DriverRequestState,
  RequestEmailDispatchStatus,
  StopMilestoneType,
} from "./delivery.enums";
import { driverRequestActionResponseSchema } from "./driver-requests/dto/driver-request.dto";
import { moveStopSchema } from "./stops/dto/stop-operation.dto";

const requestId = "11111111-1111-4111-8111-111111111111";
const stopId = "22222222-2222-4222-8222-222222222222";

describe("delivery runtime vocabulary", () => {
  it("keeps domain enum values aligned with PostgreSQL definitions", () => {
    expect(Object.values(DeliveryStatus)).toStrictEqual(
      deliveryStatus.enumValues
    );

    expect(Object.values(DeliveryStopType)).toStrictEqual(
      deliveryStopType.enumValues
    );

    expect(Object.values(DriverRequestState)).toStrictEqual(
      driverRequestState.enumValues
    );

    expect(Object.values(RequestEmailDispatchStatus)).toStrictEqual(
      requestEmailDispatchStatus.enumValues
    );

    expect(Object.values(StopMilestoneType)).toStrictEqual(
      stopMilestoneType.enumValues
    );
  });

  it("keeps driver decisions limited to accepted and declined", () => {
    for (const state of ["accepted", "declined"]) {
      expect(
        driverActionResponseSchema.safeParse({ state }).success
      ).toBeTruthy();
    }

    for (const state of ["pending", "revoked", "unknown"]) {
      expect(
        driverActionResponseSchema.safeParse({ state }).success
      ).toBeFalsy();
    }
  });

  it("preserves internal activity dispatch validation", () => {
    for (const status of ["queued", "sent", "failed", "suppressed"]) {
      expect(
        activityDetailsSchema.safeParse({
          kind: "email_dispatch",
          requestId,
          status,
          failureSummary: null,
        }).success
      ).toBeTruthy();
    }

    for (const status of ["sending", "unknown"]) {
      expect(
        activityDetailsSchema.safeParse({
          kind: "email_dispatch",
          requestId,
          status,
          failureSummary: null,
        }).success
      ).toBeFalsy();
    }
  });

  it("preserves driver request activity actions", () => {
    for (const action of ["sent", "accepted", "declined", "revoked"]) {
      expect(
        activityDetailsSchema.safeParse({
          kind: "driver_request",
          requestId,
          email: "driver@example.com",
          action,
        }).success
      ).toBeTruthy();
    }

    expect(
      activityDetailsSchema.safeParse({
        kind: "driver_request",
        requestId,
        email: "driver@example.com",
        action: "pending",
      }).success
    ).toBeFalsy();
  });

  it("preserves public free-form email status fields", () => {
    expect(
      activityEventSchema.safeParse({
        id: "activity-1",
        occurredAt: new Date("2026-09-29T10:00:00.000Z"),
        actorId: null,
        actorName: null,
        kind: "email_dispatch",
        requestId,
        status: "provider_specific_status",
        failureSummary: null,
      }).success
    ).toBeTruthy();

    expect(
      driverRequestActionResponseSchema.safeParse({
        request: {
          id: requestId,
          email: "driver@example.com",
          state: "pending",
          emailStatus: "provider_specific_status",
        },
      }).success
    ).toBeTruthy();
  });

  it("preserves direction and milestone validation", () => {
    expect(moveStopSchema.safeParse({ direction: "up" }).success).toBeTruthy();

    expect(
      moveStopSchema.safeParse({ direction: "down" }).success
    ).toBeTruthy();

    expect(moveStopSchema.safeParse({ direction: "left" }).success).toBeFalsy();

    for (const milestone of ["arrival", "departure"]) {
      expect(
        activityDetailsSchema.safeParse({
          kind: "milestone",
          stopId,
          stopLabel: "Origin",
          milestone,
          oldValue: null,
          newValue: null,
        }).success
      ).toBeTruthy();
    }

    expect(
      activityDetailsSchema.safeParse({
        kind: "milestone",
        stopId,
        stopLabel: "Origin",
        milestone: "unknown",
        oldValue: null,
        newValue: null,
      }).success
    ).toBeFalsy();
  });
});
