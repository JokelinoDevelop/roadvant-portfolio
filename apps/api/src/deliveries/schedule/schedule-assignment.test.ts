import { describe, expect, it } from "vitest";

import { scheduleAssignment } from "./schedule-assignment";

const DRIVER = "6f0a4f8e-6d0b-4b83-9d5c-2f6f3d5c1a11";

const load = {
  carrierName: null,
  requestEmail: null,
  requestExpired: false,
  requestState: null,
  rosterDriverId: null,
  status: "awaiting_driver",
} as const;

describe(scheduleAssignment, () => {
  it("keeps a load on its own driver while they hold it or may still answer", () => {
    expect(
      scheduleAssignment({
        ...load,
        requestState: "accepted",
        rosterDriverId: DRIVER,
        status: "active",
      })
    ).toStrictEqual({
      kind: "driver",
      rosterDriverId: DRIVER,
      state: "confirmed",
    });

    expect(
      scheduleAssignment({
        ...load,
        requestState: "pending",
        rosterDriverId: DRIVER,
      })
    ).toStrictEqual({
      kind: "driver",
      rosterDriverId: DRIVER,
      state: "offered",
    });

    // Chosen on a draft, nothing sent yet.
    expect(
      scheduleAssignment({ ...load, rosterDriverId: DRIVER, status: "draft" })
    ).toStrictEqual({
      kind: "driver",
      rosterDriverId: DRIVER,
      state: "planned",
    });
  });

  it.each(["declined", "revoked", "cancelled"] as const)(
    "frees the driver once their request is %s",
    (requestState) => {
      expect(
        scheduleAssignment({ ...load, requestState, rosterDriverId: DRIVER })
      ).toStrictEqual({ kind: "unassigned" });
    }
  );

  it("frees the driver when their request ran out unanswered", () => {
    expect(
      scheduleAssignment({
        ...load,
        requestExpired: true,
        requestState: "pending",
        rosterDriverId: DRIVER,
      })
    ).toStrictEqual({ kind: "unassigned" });
  });

  it("leaves a completed load with the driver who ran it", () => {
    expect(
      scheduleAssignment({
        ...load,
        requestState: "revoked",
        rosterDriverId: DRIVER,
        status: "completed",
      })
    ).toStrictEqual({
      kind: "driver",
      rosterDriverId: DRIVER,
      state: "confirmed",
    });
  });

  it("names the carrier, or the outside driver asked by email", () => {
    expect(
      scheduleAssignment({
        ...load,
        carrierName: "Lone Star Freight Lines",
        requestEmail: "noah@lonestar.test",
        requestState: "accepted",
        status: "active",
      })
    ).toStrictEqual({ kind: "outside", name: "Lone Star Freight Lines" });

    expect(
      scheduleAssignment({
        ...load,
        requestEmail: "noah@lonestar.test",
        requestState: "pending",
      })
    ).toStrictEqual({ kind: "outside", name: "noah@lonestar.test" });

    // A carrier whose driver declined still has to be covered.
    expect(
      scheduleAssignment({
        ...load,
        carrierName: "Lone Star Freight Lines",
        requestState: "declined",
      })
    ).toStrictEqual({ kind: "unassigned" });
  });
});
