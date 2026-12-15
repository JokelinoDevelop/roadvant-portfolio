import type { DriverRequest } from "@/core/database/schemas";

type AssignmentFacts = {
  status: "draft" | "awaiting_driver" | "active" | "completed" | "cancelled";
  rosterDriverId: string | null;
  carrierName: string | null;
  /** The latest driver request, whatever its state; null when none was sent. */
  requestState: DriverRequest["state"] | null;
  requestEmail: string | null;
  /** A pending request past its expiry. */
  requestExpired: boolean;
};

export type ScheduleAssignment =
  | {
      kind: "driver";
      rosterDriverId: string;
      state: "confirmed" | "offered" | "planned";
    }
  | { kind: "outside"; name: string | null }
  | { kind: "unassigned" };

/**
 * Whose row a load sits on. A driver who declined, was taken off or never
 * answered in time is free again, so that load is unassigned; a completed
 * load stays with whoever ran it.
 */
export function scheduleAssignment(facts: AssignmentFacts): ScheduleAssignment {
  const held = facts.requestState === "accepted";

  const offered = facts.requestState === "pending" && !facts.requestExpired;

  // Nothing sent yet: the driver or carrier chosen on the load is the plan.
  const planned = facts.requestState === null;

  if (facts.rosterDriverId) {
    if (held || facts.status === "completed") {
      return {
        kind: "driver",
        rosterDriverId: facts.rosterDriverId,
        state: "confirmed",
      };
    }

    if (offered || planned) {
      return {
        kind: "driver",
        rosterDriverId: facts.rosterDriverId,
        state: offered ? "offered" : "planned",
      };
    }

    return { kind: "unassigned" };
  }

  if (held || offered) {
    return { kind: "outside", name: facts.carrierName ?? facts.requestEmail };
  }

  if (facts.carrierName && (planned || facts.status === "completed")) {
    return { kind: "outside", name: facts.carrierName };
  }

  return { kind: "unassigned" };
}
