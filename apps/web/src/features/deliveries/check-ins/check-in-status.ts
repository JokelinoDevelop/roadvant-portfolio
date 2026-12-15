import type { DeliveryDetail } from "../deliveries.types";

export type CheckIn = NonNullable<DeliveryDetail["latestCheckIn"]>;

/** An answer this recent still explains a late or silent load (the API's own rule). */
const ANSWER_STANDS_MS = 60 * 60_000;

/**
 * Where the latest check-in stands for the dispatcher. An open check-in past
 * its reply window reads as unanswered before the scan marks it expired.
 */
export type CheckInStatus =
  | { kind: "waiting"; minutesLeft: number }
  | { kind: "unanswered" }
  | {
      kind: "answered";
      checkIn: CheckIn & { answer: NonNullable<CheckIn["answer"]> };
    }
  | { kind: "none" };

export function checkInStatus(
  checkIn: CheckIn | null,
  nowMs: number
): CheckInStatus {
  if (!checkIn || checkIn.state === "voided") {
    return { kind: "none" };
  }

  if (checkIn.state === "answered" && checkIn.answer) {
    return {
      kind: "answered",
      checkIn: { ...checkIn, answer: checkIn.answer },
    };
  }

  const leftMs = Date.parse(checkIn.expiresAt) - nowMs;

  if (checkIn.state === "open" && leftMs > 0) {
    // Whole minutes left, at least one while any time is: the clock the
    // caller passes is truncated to the minute, so rounding up would overstate.
    return {
      kind: "waiting",
      minutesLeft: Math.max(1, Math.floor(leftMs / 60_000)),
    };
  }

  return { kind: "unanswered" };
}

/** The driver's answer while it still explains the load; null otherwise. */
export function standingAnswer(checkIn: CheckIn | null, nowMs: number) {
  const status = checkInStatus(checkIn, nowMs);

  if (status.kind !== "answered") {
    return null;
  }

  const answeredAt = Date.parse(
    status.checkIn.answeredAt ?? status.checkIn.requestedAt
  );

  return nowMs - answeredAt < ANSWER_STANDS_MS ? status.checkIn : null;
}
