import { describe, expect, it } from "vitest";

import { presenceEvidence } from "./presence-evidence";
import type { PresenceVisit } from "./presence-evidence";

const at = (time: string) => new Date(`2026-11-01T${time}:00.000Z`);

function visit(id: string, from: string, to: string | null): PresenceVisit {
  return {
    id,
    enteredAt: at(from),
    exitedAt: to ? at(to) : null,
    lastInsideAt: at(to ?? from),
  };
}

const tapped = {
  arrivedAt: at("08:00"),
  departedAt: at("10:00"),
  arrivalVisitId: null,
  departureVisitId: null,
};

describe(presenceEvidence, () => {
  it("uses the visit a detected time rests on", () => {
    const evidence = presenceEvidence({ ...tapped, arrivalVisitId: "linked" }, [
      visit("longer", "07:00", "11:00"),
      visit("linked", "08:00", "10:00"),
    ]);

    expect(evidence).toMatchObject({ visitId: "linked", dwellMinutes: 120 });
  });

  it("matches tapped times to the visit overlapping them longest", () => {
    const evidence = presenceEvidence(tapped, [
      visit("passing", "07:50", "08:10"),
      visit("stay", "08:05", "09:55"),
    ]);

    expect(evidence).toMatchObject({
      visitId: "stay",
      dwellMinutes: 110,
      disagreesWithRecorded: false,
    });
  });

  it("flags a visit whose dwell differs from the recorded one by over 30 minutes", () => {
    expect(
      presenceEvidence(tapped, [visit("short", "08:00", "08:40")])
    ).toMatchObject({ disagreesWithRecorded: true });
  });

  it("has no evidence without an overlapping visit or recorded times", () => {
    expect(
      presenceEvidence(tapped, [visit("other", "12:00", "13:00")])
    ).toBeNull();

    expect(
      presenceEvidence({ ...tapped, departedAt: null }, [
        visit("stay", "08:00", "10:00"),
      ])
    ).toBeNull();
  });
});
