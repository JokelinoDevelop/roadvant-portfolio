/**
 * Driver check-in vocabulary and limits: a short "where are you?" asked of
 * the driver when the location data cannot answer it. The API enforces them;
 * web and mobile show the same choices.
 */

/** Why a check-in was requested: by the attention scan, or by a dispatcher. */
export const CHECK_IN_TRIGGERS = [
  "running_late",
  "no_location",
  "manual",
] as const;

export type CheckInTrigger = (typeof CHECK_IN_TRIGGERS)[number];

/**
 * Where a check-in stands. `open` waits for the driver; it ends `answered`,
 * `expired` (no reply in time) or `voided` (the load closed or the driver
 * was released before a reply).
 */
export const CHECK_IN_STATES = [
  "open",
  "answered",
  "expired",
  "voided",
] as const;

export type CheckInState = (typeof CHECK_IN_STATES)[number];

/** The driver's answers, each one tap. */
export const CHECK_IN_ANSWERS = [
  "on_my_way",
  "stopped_traffic",
  "stopped_break",
  "at_stop_waiting",
  "problem",
] as const;

export type CheckInAnswer = (typeof CHECK_IN_ANSWERS)[number];

/** Short labels for the answers, as the driver taps them and the broker reads them. */
export const CHECK_IN_ANSWER_LABELS: Record<CheckInAnswer, string> = {
  on_my_way: "On my way",
  stopped_traffic: "Stuck in traffic",
  stopped_break: "On a break",
  at_stop_waiting: "Waiting at the stop",
  problem: "Problem",
};

/** Delay choices in minutes; 90 stands for "90 minutes or more". */
export const CHECK_IN_DELAY_MINUTES = [15, 30, 60, 90] as const;

/** Characters in an optional note, after trimming. */
export const MAX_CHECK_IN_NOTE_LENGTH = 280;
