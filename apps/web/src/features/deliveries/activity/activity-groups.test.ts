import { describe, expect, it } from "vitest";

import type { DeliveryActivityEvent } from "../deliveries.types";
import { groupActivity } from "./activity-groups";

type CheckIn = Extract<DeliveryActivityEvent, { kind: "check_in" }>;

function checkIn(id: string, action: CheckIn["action"]): CheckIn {
  return {
    action,
    actorId: null,
    actorName: null,
    checkInId: "check-in-1",
    answer: action === "answered" ? "on_my_way" : null,
    delayMinutes: null,
    id,
    kind: "check_in",
    occurredAt: "2026-12-03T09:00:00.000Z",
    trigger: "no_location",
  };
}

/** "event a" for a single row, "group of 4, 2 unanswered" for a folded run. */
function summary(events: DeliveryActivityEvent[]) {
  return groupActivity(events).map((item) =>
    item.kind === "event"
      ? `event ${item.event.id}`
      : `group of ${item.events.length}, ${item.unanswered} unanswered`
  );
}

describe(groupActivity, () => {
  it("folds a run of asks nobody answered into one row", () => {
    expect(
      summary([
        checkIn("d", "expired"),
        checkIn("c", "requested"),
        checkIn("b", "expired"),
        checkIn("a", "requested"),
      ])
    ).toStrictEqual(["group of 4, 2 unanswered"]);
  });

  it("leaves a single unanswered ask as its own rows", () => {
    expect(
      summary([checkIn("b", "expired"), checkIn("a", "requested")])
    ).toStrictEqual(["event b", "event a"]);
  });

  it("ends a run at the driver's answer, which stays visible", () => {
    expect(
      summary([
        checkIn("f", "expired"),
        checkIn("e", "requested"),
        checkIn("d", "answered"),
        checkIn("c", "requested"),
        checkIn("b", "expired"),
        checkIn("a", "requested"),
      ])
    ).toStrictEqual([
      "event f",
      "event e",
      "event d",
      "event c",
      "event b",
      "event a",
    ]);
  });
});
