import { describe, expect, it } from "vitest";

import {
  calculateDetention,
  resolveDetentionRules,
} from "./detention-calculation";
import type { StopTimes } from "./detention-calculation";

const at = (time: string) => new Date(`2026-11-01T${time}:00.000Z`);

const rules = { freeMinutes: 120, rateCents: 6000, roundingMinutes: 15 };

function stop(overrides: Partial<StopTimes>): StopTimes {
  return {
    appointmentStart: null,
    arrivedAt: at("08:00"),
    departedAt: at("08:00"),
    ...overrides,
  };
}

describe(calculateDetention, () => {
  it("bills the wait beyond free time at the hourly rate", () => {
    expect(
      calculateDetention(stop({ departedAt: at("11:30") }), rules)
    ).toStrictEqual({
      known: true,
      waitStartedAt: at("08:00"),
      waitEndedAt: at("11:30"),
      waitMinutes: 210,
      billableMinutes: 90,
      amountCents: 9000,
    });
  });

  it("bills nothing while the wait stays within free time", () => {
    expect(
      calculateDetention(stop({ departedAt: at("10:00") }), rules)
    ).toMatchObject({ known: true, waitMinutes: 120, billableMinutes: 0 });
  });

  it("starts counting at the appointment when the driver arrived early", () => {
    const early = stop({
      appointmentStart: at("09:00"),
      arrivedAt: at("07:30"),
      departedAt: at("11:30"),
    });

    expect(calculateDetention(early, rules)).toMatchObject({
      waitStartedAt: at("09:00"),
      waitMinutes: 150,
      billableMinutes: 30,
      amountCents: 3000,
    });
  });

  it("counts from arrival when the driver arrived after the appointment start", () => {
    const late = stop({
      appointmentStart: at("07:00"),
      arrivedAt: at("08:00"),
      departedAt: at("10:30"),
    });

    expect(calculateDetention(late, rules)).toMatchObject({
      waitStartedAt: at("08:00"),
      billableMinutes: 30,
    });
  });

  it("bills nothing when the driver left before the appointment started", () => {
    const leftEarly = stop({
      appointmentStart: at("12:00"),
      arrivedAt: at("08:00"),
      departedAt: at("11:00"),
    });

    expect(calculateDetention(leftEarly, rules)).toMatchObject({
      waitMinutes: 0,
      billableMinutes: 0,
      amountCents: 0,
    });
  });

  it("rounds billable minutes down to the increment, dropping partial minutes", () => {
    // 2h free + 44m 59s billable → 44 whole minutes → 30 at a 15-minute step.
    const departedAt = new Date(at("10:44").getTime() + 59_000);

    expect(calculateDetention(stop({ departedAt }), rules)).toMatchObject({
      billableMinutes: 30,
      amountCents: 3000,
    });

    expect(
      calculateDetention(stop({ departedAt }), { ...rules, roundingMinutes: 1 })
    ).toMatchObject({ billableMinutes: 44, amountCents: 4400 });
  });

  it("rounds the amount to the nearest cent", () => {
    expect(
      calculateDetention(stop({ departedAt: at("10:07") }), {
        ...rules,
        rateCents: 5555,
        roundingMinutes: 1,
      })
    ).toMatchObject({ billableMinutes: 7, amountCents: 648 });
  });

  it("is unknown until both arrival and departure are recorded", () => {
    expect(calculateDetention(stop({ departedAt: null }), rules)).toStrictEqual(
      {
        known: false,
      }
    );

    expect(
      calculateDetention(
        stop({ arrivedAt: null, departedAt: at("12:00") }),
        rules
      )
    ).toStrictEqual({ known: false });
  });

  it("reports minutes but no amount when no rate is configured", () => {
    expect(
      calculateDetention(stop({ departedAt: at("11:00") }), {
        ...rules,
        rateCents: null,
      })
    ).toMatchObject({ billableMinutes: 60, amountCents: null });
  });
});

describe(resolveDetentionRules, () => {
  const defaults = {
    currency: "USD",
    detentionFreeMinutes: 120,
    detentionRateCents: 5000,
    detentionRoundingMinutes: 15,
  };

  it("uses the organization defaults without a customer override", () => {
    expect(
      resolveDetentionRules(defaults, {
        detentionFreeMinutes: null,
        detentionRateCents: null,
      })
    ).toStrictEqual({
      freeMinutes: 120,
      rateCents: 5000,
      roundingMinutes: 15,
      currency: "USD",
      source: "organization",
    });
  });

  it("lets each customer override replace only the default it covers", () => {
    expect(
      resolveDetentionRules(defaults, {
        detentionFreeMinutes: 60,
        detentionRateCents: null,
      })
    ).toMatchObject({ freeMinutes: 60, rateCents: 5000, source: "customer" });

    expect(
      resolveDetentionRules(
        { ...defaults, detentionRateCents: null },
        { detentionFreeMinutes: null, detentionRateCents: 7500 }
      )
    ).toMatchObject({ freeMinutes: 120, rateCents: 7500, source: "customer" });
  });
});
