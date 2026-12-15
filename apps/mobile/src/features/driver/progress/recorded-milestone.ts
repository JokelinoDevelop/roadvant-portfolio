import { formatStopClock } from "../appointments/stop-window-countdown";

export type MilestoneSource = "driver" | "broker" | "detected";

/**
 * "Arrived 10:42", or "Arrived 10:42 (automatic)" when the time came from
 * the truck's location rather than a tap: the driver sees why a stop moved
 * on without them, and that tapping is no longer needed.
 */
export function recordedMilestoneLabel(
  milestone: "arrival" | "departure",
  at: string,
  source: MilestoneSource | null | undefined,
  timeZone: string
) {
  const verb = milestone === "arrival" ? "Arrived" : "Departed";
  const clock = formatStopClock(new Date(at), timeZone) ?? "";
  const label = `${verb} ${clock}`.trim();

  return source === "detected" ? `${label} (automatic)` : label;
}
