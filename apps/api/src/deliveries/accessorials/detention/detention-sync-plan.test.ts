import { describe, expect, it } from "vitest";

import type { DetentionRules } from "./detention-calculation";
import { planDetentionSync } from "./detention-sync-plan";

const at = (time: string) => new Date(`2026-11-01T${time}:00.000Z`);

const currentRules: DetentionRules = {
  freeMinutes: 120,
  rateCents: 6000,
  roundingMinutes: 15,
  currency: "USD",
  source: "organization",
};

const threeHourWait = {
  appointmentStart: null,
  arrivedAt: at("08:00"),
  departedAt: at("11:00"),
};

/** A pending row calculated earlier, with rules that have since changed. */
const pendingRow = {
  id: "row-1",
  status: "pending" as const,
  adjustedAt: null,
  minutes: 60,
  amountCents: 4000,
  rateCents: 4000,
  freeMinutes: 120,
  roundingMinutes: 15,
  ruleSource: "customer" as const,
  currency: "CAD",
  waitStartedAt: at("08:00"),
  waitEndedAt: at("11:00"),
};

describe(planDetentionSync, () => {
  it("creates a row that snapshots the current rules when the wait is billable", () => {
    expect(planDetentionSync(null, threeHourWait, currentRules)).toStrictEqual({
      action: "create",
      values: {
        minutes: 60,
        rateCents: 6000,
        freeMinutes: 120,
        roundingMinutes: 15,
        ruleSource: "organization",
        waitStartedAt: at("08:00"),
        waitEndedAt: at("11:00"),
        amountCents: 6000,
        currency: "USD",
      },
    });
  });

  it("creates nothing within free time, without a rate, or at a zero rate", () => {
    expect(
      planDetentionSync(
        null,
        { ...threeHourWait, departedAt: at("10:10") },
        currentRules
      )
    ).toStrictEqual({ action: "none" });

    for (const rateCents of [null, 0]) {
      expect(
        planDetentionSync(null, threeHourWait, { ...currentRules, rateCents })
      ).toStrictEqual({ action: "none" });
    }
  });

  it("recalculates a pending row with its snapshot, not the current rules", () => {
    expect(
      planDetentionSync(
        pendingRow,
        { ...threeHourWait, departedAt: at("12:00") },
        currentRules
      )
    ).toStrictEqual({
      action: "update",
      id: "row-1",
      values: expect.objectContaining({
        minutes: 120,
        rateCents: 4000,
        amountCents: 8000,
        currency: "CAD",
        ruleSource: "customer",
        waitEndedAt: at("12:00"),
      }),
    });
  });

  it("leaves a pending row alone when the corrected times change nothing", () => {
    expect(
      planDetentionSync(pendingRow, threeHourWait, currentRules)
    ).toStrictEqual({ action: "none" });
  });

  it("removes a pending row once the wait is no longer billable or a tap is cleared", () => {
    expect(
      planDetentionSync(
        pendingRow,
        { ...threeHourWait, departedAt: at("09:30") },
        currentRules
      )
    ).toStrictEqual({ action: "remove", id: "row-1" });

    expect(
      planDetentionSync(
        pendingRow,
        { ...threeHourWait, departedAt: null },
        currentRules
      )
    ).toStrictEqual({ action: "remove", id: "row-1" });
  });

  it("never changes decided or broker-adjusted rows", () => {
    const corrected = { ...threeHourWait, departedAt: at("09:00") };

    for (const status of ["approved", "waived", "billed"] as const) {
      expect(
        planDetentionSync({ ...pendingRow, status }, corrected, currentRules)
      ).toStrictEqual({ action: "none" });
    }

    expect(
      planDetentionSync(
        { ...pendingRow, adjustedAt: at("13:00") },
        corrected,
        currentRules
      )
    ).toStrictEqual({ action: "none" });
  });
});
