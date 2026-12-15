import { describe, expect, it } from "vitest";

import { createDeliveryFixture } from "../../shared/testing/delivery-fixture";
import { nextStepFor } from "./next-step";

const NOW = Date.parse("2026-11-25T15:00:00.000Z");
const MINUTE = 60_000;

const at = (offsetMinutes: number) =>
  new Date(NOW + offsetMinutes * MINUTE).toISOString();

type StopOverrides = {
  type?: "pickup" | "dropoff";
  appointmentStart?: string | null;
  appointmentEnd?: string | null;
  arrivedAt?: string | null;
  departedAt?: string | null;
};

function stop(position: number, overrides: StopOverrides = {}) {
  return {
    id: `stop-${position}`,
    position,
    type: position === 0 ? ("pickup" as const) : ("dropoff" as const),
    locationName: `Stop ${position + 1}`,
    street: null,
    city: null,
    region: null,
    postalCode: null,
    country: null,
    timeZone: "America/Denver",
    appointmentStart: null,
    appointmentEnd: null,
    instructions: null,
    customerLocationId: null,
    coordinates: null,
    arrivalArea: null,
    arrivedAt: null,
    departedAt: null,
    arrivalSource: null,
    departureSource: null,
    arrivalFarFromStopAt: null,
    visitedOutOfOrderAt: null,
    legDistanceMeters: null,
    ...overrides,
  };
}

const openRequest = createDeliveryFixture().currentRequest;

describe(nextStepFor, () => {
  it("asks for a route when a draft has no stops", () => {
    expect(
      nextStepFor(createDeliveryFixture({ status: "draft", stops: [] }), NOW)
    ).toStrictEqual({ kind: "plan_route" });
  });

  it("asks for a driver when the last request was declined, at risk close to pickup", () => {
    const step = nextStepFor(
      createDeliveryFixture({
        status: "awaiting_driver",
        currentRequest: openRequest && { ...openRequest, state: "declined" },
        stops: [stop(0, { appointmentStart: at(65) }), stop(1)],
      }),
      NOW
    );

    expect(step).toMatchObject({
      kind: "needs_driver",
      tone: "at-risk",
      startsInMs: 65 * MINUTE,
    });
  });

  it("treats an expired request as no driver", () => {
    const step = nextStepFor(
      createDeliveryFixture({
        status: "awaiting_driver",
        currentRequest: openRequest && { ...openRequest, expired: true },
        stops: [stop(0, { appointmentStart: at(600) }), stop(1)],
      }),
      NOW
    );

    expect(step).toMatchObject({ kind: "needs_driver", tone: "on-time" });
  });

  it("marks a load with no driver late once the pickup window has closed, as the board does", () => {
    const step = nextStepFor(
      createDeliveryFixture({
        status: "awaiting_driver",
        currentRequest: openRequest && { ...openRequest, state: "declined" },
        stops: [
          stop(0, { appointmentStart: at(-180), appointmentEnd: at(-60) }),
          stop(1),
        ],
      }),
      NOW
    );

    expect(step).toMatchObject({ kind: "needs_driver", lateByMs: 60 * MINUTE });
  });

  it("marks an open request late once the pickup window has closed", () => {
    expect(
      nextStepFor(
        createDeliveryFixture({
          status: "awaiting_driver",
          stops: [stop(0, { appointmentEnd: at(-30) }), stop(1)],
        }),
        NOW
      )
    ).toMatchObject({ kind: "awaiting_driver", lateByMs: 30 * MINUTE });
  });

  it("waits while a request is open", () => {
    expect(
      nextStepFor(
        createDeliveryFixture({
          status: "awaiting_driver",
          stops: [stop(0), stop(1)],
        }),
        NOW
      )
    ).toMatchObject({ kind: "awaiting_driver" });
  });

  it("counts down to the next stop's window while on time", () => {
    const step = nextStepFor(
      createDeliveryFixture({
        status: "active",
        stops: [
          stop(0, { appointmentStart: at(130), appointmentEnd: at(250) }),
          stop(1),
        ],
        eta: {
          at: at(120),
          basedOnLocationAt: at(-2),
          minutesFromWindow: null,
        },
      }),
      NOW
    );

    expect(step).toMatchObject({
      kind: "to_stop",
      tone: "on-time",
      startsInMs: 130 * MINUTE,
    });
  });

  it("is at risk when the ETA lands in the window's last half hour", () => {
    const step = nextStepFor(
      createDeliveryFixture({
        status: "active",
        stops: [stop(0, { appointmentEnd: at(60) }), stop(1)],
        eta: { at: at(45), basedOnLocationAt: at(-2), minutesFromWindow: null },
      }),
      NOW
    );

    expect(step).toMatchObject({ kind: "to_stop", tone: "at-risk" });
  });

  it("is late by the ETA past the window, before the window has closed", () => {
    const step = nextStepFor(
      createDeliveryFixture({
        status: "active",
        stops: [
          stop(0, { arrivedAt: at(-600), departedAt: at(-540) }),
          stop(1, { appointmentEnd: at(10) }),
        ],
        eta: { at: at(90), basedOnLocationAt: at(-2), minutesFromWindow: 80 },
      }),
      NOW
    );

    expect(step).toMatchObject({
      kind: "late",
      lateByMs: 80 * MINUTE,
      next: { number: 2 },
    });
  });

  it("is late by the clock when the window closed without an ETA", () => {
    const step = nextStepFor(
      createDeliveryFixture({
        status: "active",
        stops: [stop(0, { appointmentEnd: at(-25) }), stop(1)],
        eta: null,
      }),
      NOW
    );

    expect(step).toMatchObject({ kind: "late", lateByMs: 25 * MINUTE });
  });

  it("is on site between arrival and departure", () => {
    expect(
      nextStepFor(
        createDeliveryFixture({
          status: "active",
          stops: [stop(0, { arrivedAt: at(-20) }), stop(1)],
        }),
        NOW
      )
    ).toMatchObject({ kind: "on_site", arrivedAt: at(-20) });
  });

  it("offers completion on a load still waiting for a driver once every stop departed", () => {
    expect(
      nextStepFor(
        createDeliveryFixture({
          status: "awaiting_driver",
          stops: [
            stop(0, { arrivedAt: at(-300), departedAt: at(-280) }),
            stop(1, { arrivedAt: at(-30), departedAt: at(-5) }),
          ],
        }),
        NOW
      )
    ).toStrictEqual({ kind: "ready_to_complete" });
  });

  it("asks to complete once every stop departed, and summarises once delivered", () => {
    const departed = [
      stop(0, { arrivedAt: at(-300), departedAt: at(-280) }),
      stop(1, { arrivedAt: at(-30), departedAt: at(-5) }),
    ];

    expect(
      nextStepFor(
        createDeliveryFixture({ status: "active", stops: departed }),
        NOW
      )
    ).toStrictEqual({ kind: "ready_to_complete" });

    expect(
      nextStepFor(
        createDeliveryFixture({ status: "completed", stops: departed }),
        NOW
      )
    ).toMatchObject({ kind: "delivered", last: { number: 2 } });
  });
});
