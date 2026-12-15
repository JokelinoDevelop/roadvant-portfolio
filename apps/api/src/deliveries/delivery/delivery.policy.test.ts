import { describe, expect, it } from "vitest";

import type { DeliveryActionContext } from "./delivery-policy.types";
import {
  canCompleteStatus,
  canRecordStopProgress,
  hasDepartedStops,
  hasFailedEmailDispatch,
  isActiveRequest,
  isDeliveryOpen,
  isPendingRequest,
  isRequestExpired,
  readyStopsIssue,
  DeliveryPolicy,
} from "./delivery.policy";

const policy = new DeliveryPolicy();

const pickup = {
  type: "pickup",
  locationName: "Origin",
  street: "1 Main",
  city: "Skopje",
  country: "MK",
  appointmentStart: null,
  appointmentEnd: null,
  departedAt: null,
} as const;

const dropoff = {
  type: "dropoff",
  locationName: "Destination",
  street: "2 Main",
  city: "Ohrid",
  country: "MK",
  appointmentStart: null,
  appointmentEnd: null,
  departedAt: null,
} as const;

function context(
  overrides: Partial<DeliveryActionContext> = {}
): DeliveryActionContext {
  return {
    status: "draft",
    stops: [],
    request: null,
    ...overrides,
  };
}

describe("delivery action rules", () => {
  it("expires a request at its expiry instant, never when none is set", () => {
    const expiresAt = new Date("2026-11-10T12:00:00.000Z");

    expect(
      isRequestExpired(expiresAt, new Date("2026-11-10T11:59:59.999Z"))
    ).toBeFalsy();

    expect(isRequestExpired(expiresAt, expiresAt)).toBeTruthy();

    expect(
      isRequestExpired(null, new Date("2100-01-01T00:00:00.000Z"))
    ).toBeFalsy();
  });

  it("treats completed and cancelled deliveries as closed", () => {
    expect(isDeliveryOpen("draft")).toBeTruthy();
    expect(isDeliveryOpen("awaiting_driver")).toBeTruthy();
    expect(isDeliveryOpen("active")).toBeTruthy();
    expect(isDeliveryOpen("completed")).toBeFalsy();
    expect(isDeliveryOpen("cancelled")).toBeFalsy();
  });

  it("allows completion from awaiting_driver or active regardless of driver acceptance", () => {
    expect(canCompleteStatus("awaiting_driver")).toBeTruthy();
    expect(canCompleteStatus("active")).toBeTruthy();
    expect(canCompleteStatus("draft")).toBeFalsy();
    expect(canCompleteStatus("completed")).toBeFalsy();
    expect(canCompleteStatus("cancelled")).toBeFalsy();
  });

  it.each([
    ["draft", false],
    ["awaiting_driver", true],
    ["active", true],
    ["completed", false],
    ["cancelled", false],
  ] as const)(
    "reports stop progress eligibility for %s deliveries",
    (status, eligible) => {
      expect(canRecordStopProgress(status)).toBe(eligible);

      expect(
        policy
          .availableActions(context({ status }))
          .includes("record_stop_progress")
      ).toBe(eligible);
    }
  );

  it("requires pickup, drop-off, and departure for every current stop", () => {
    expect(hasDepartedStops([])).toBeFalsy();

    expect(
      hasDepartedStops([{ type: "pickup", departedAt: new Date() }])
    ).toBeFalsy();

    expect(
      hasDepartedStops([
        { type: "pickup", departedAt: new Date() },
        { type: "dropoff", departedAt: null },
      ])
    ).toBeFalsy();

    expect(
      hasDepartedStops([
        { type: "pickup", departedAt: new Date() },
        { type: "dropoff", departedAt: new Date() },
      ])
    ).toBeTruthy();

    expect(
      hasDepartedStops([
        { type: "pickup", departedAt: new Date() },
        { type: "dropoff", departedAt: new Date() },
        { type: "pickup", departedAt: null },
      ])
    ).toBeFalsy();
  });

  it("returns the first readiness message for missing stop types or blank address fields", () => {
    expect(readyStopsIssue([])).toBe(
      "A driver request requires at least one pickup and one drop-off"
    );

    expect(readyStopsIssue([pickup])).toBe(
      "A driver request requires at least one pickup and one drop-off"
    );

    expect(readyStopsIssue([{ ...pickup, street: "  " }, dropoff])).toBe(
      "Every stop needs a location name, street, city, and country"
    );

    expect(readyStopsIssue([pickup, dropoff])).toBeNull();
  });

  it.each([
    ["reversed", "2026-09-20T09:00:00.000Z", "2026-09-20T08:00:00.000Z"],
    ["equal", "2026-09-20T08:00:00.000Z", "2026-09-20T08:00:00.000Z"],
  ])("rejects %s appointment bounds", (_name, start, end) => {
    expect(
      readyStopsIssue([
        {
          ...pickup,
          appointmentStart: new Date(start),
          appointmentEnd: new Date(end),
        },
        dropoff,
      ])
    ).toBe("Appointment end must be after appointment start");
  });

  it("treats pending and accepted requests as active", () => {
    expect([
      isActiveRequest({ state: "pending" }),
      isActiveRequest({ state: "accepted" }),
      isActiveRequest(null),
      isActiveRequest({ state: "declined" }),
      isActiveRequest({ state: "revoked" }),
    ]).toStrictEqual([true, true, false, false, false]);
  });

  it("allows retries only for pending requests", () => {
    const missingRequest: Parameters<typeof isPendingRequest>[0] = undefined;

    expect([
      isPendingRequest({ state: "pending" }),
      isPendingRequest({ state: "accepted" }),
      isPendingRequest(missingRequest),
    ]).toStrictEqual([true, false, false]);
  });

  it("allows retry only when the latest dispatch failed", () => {
    const missingStatus: Parameters<typeof hasFailedEmailDispatch>[0] =
      undefined;

    expect([
      hasFailedEmailDispatch("failed"),
      hasFailedEmailDispatch(null),
      hasFailedEmailDispatch(missingStatus),
      hasFailedEmailDispatch("queued"),
      hasFailedEmailDispatch("sent"),
      hasFailedEmailDispatch("suppressed"),
    ]).toStrictEqual([true, false, false, false, false, false]);
  });
});

describe("DeliveryPolicy.availableActions", () => {
  it("returns eligible actions in canonical wire order", () => {
    expect(
      policy.availableActions({
        ...context({
          status: "active",
          request: { state: "pending", emailStatus: "failed", expired: false },
        }),
        stops: [
          { ...pickup, departedAt: new Date("2026-09-20T08:00:00.000Z") },
          { ...dropoff, departedAt: new Date("2026-09-20T12:00:00.000Z") },
        ],
      })
    ).toStrictEqual([
      "edit",
      "replace_stops",
      "cancel",
      "send_request",
      "revoke_request",
      "retry_email",
      "complete",
      "record_stop_progress",
    ]);
  });

  it("does not offer an email retry for an expired request", () => {
    expect(
      policy.availableActions(
        context({
          status: "awaiting_driver",
          stops: [pickup, dropoff],
          request: { state: "pending", emailStatus: "failed", expired: true },
        })
      )
    ).not.toContain("retry_email");
  });

  it("permits revoke for accepted requests", () => {
    expect(
      policy.availableActions(
        context({
          status: "awaiting_driver",
          stops: [pickup, dropoff],
          request: { state: "accepted", emailStatus: "failed", expired: false },
        })
      )
    ).toStrictEqual([
      "edit",
      "replace_stops",
      "cancel",
      "send_request",
      "revoke_request",
      "record_stop_progress",
    ]);
  });

  it("returns no actions for completed or cancelled deliveries", () => {
    expect(
      policy.availableActions(
        context({ status: "completed", stops: [pickup, dropoff] })
      )
    ).toStrictEqual([]);

    expect(
      policy.availableActions(
        context({ status: "cancelled", stops: [pickup, dropoff] })
      )
    ).toStrictEqual([]);
  });
});
