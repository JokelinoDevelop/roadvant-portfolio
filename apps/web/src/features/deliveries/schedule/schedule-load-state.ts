import type { ScheduledLoad } from "./schedule.queries";

/** What a bar says about its load: what is wrong first, then who has it. */
export type ScheduleLoadState =
  | "delivered"
  | "late"
  | "running_late"
  | "unassigned"
  | "offered"
  | "planned"
  | "on_the_road"
  | "assigned";

export function scheduleLoadState({
  status,
  lateness,
  assignment,
}: ScheduledLoad): ScheduleLoadState {
  if (status === "completed") {
    return "delivered";
  }

  if (lateness !== null) {
    return lateness;
  }

  if (assignment.kind === "unassigned") {
    return "unassigned";
  }

  if (assignment.kind === "driver" && assignment.state !== "confirmed") {
    return assignment.state;
  }

  return status === "active" ? "on_the_road" : "assigned";
}

export const scheduleLoadStateLabels: Record<ScheduleLoadState, string> = {
  assigned: "Assigned",
  delivered: "Delivered",
  late: "Late",
  offered: "Waiting for the driver",
  on_the_road: "On the road",
  planned: "Not sent to the driver yet",
  running_late: "Running late",
  unassigned: "Needs a driver",
};

function placeOf(end: ScheduledLoad["origin"]) {
  return end?.city ?? end?.region ?? null;
}

/** The two ends of the load's lane; either may be unknown. */
export function scheduleLane(load: ScheduledLoad) {
  return {
    destination: placeOf(load.destination),
    origin: placeOf(load.origin),
  };
}

/** "Houston → Oklahoma City", one end alone, or nothing when neither is known. */
export function scheduleLaneLabel(load: ScheduledLoad) {
  const { origin, destination } = scheduleLane(load);

  return origin && destination && origin !== destination
    ? `${origin} → ${destination}`
    : (origin ?? destination ?? "");
}
