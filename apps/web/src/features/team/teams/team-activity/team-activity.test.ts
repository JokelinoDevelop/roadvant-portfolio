import { describe, expect, it } from "vitest";

import { describeTeamActivity, condenseTeamActivity } from "./team-activity";
import type { TeamActivityEvent } from "./team-activity";

const ada = { id: "ada", name: "Ada" };
const ben = { id: "ben", name: "Ben" };

let nextId = 0;

function renamed(
  actor: TeamActivityEvent["actor"],
  previousName: string,
  teamName: string
): TeamActivityEvent {
  nextId += 1;

  return {
    id: `event-${nextId}`,
    occurredAt: "2026-11-29T10:00:00.000Z",
    actor,
    details: { kind: "team_renamed", teamId: "team", teamName, previousName },
  };
}

function assigned(customerName: string): TeamActivityEvent {
  nextId += 1;

  return {
    id: `event-${nextId}`,
    occurredAt: "2026-11-29T09:00:00.000Z",
    actor: ada,
    details: {
      kind: "customer_assigned",
      teamId: "team",
      teamName: "North",
      customerId: "customer",
      customerName,
    },
  };
}

describe(condenseTeamActivity, () => {
  it("reads one person's run of renames as a single change", () => {
    // Newest first, as the log is served.
    const feed = condenseTeamActivity([
      renamed(ada, "B", "C"),
      renamed(ada, "A", "B"),
      assigned("Acme"),
    ]);

    expect(feed.map((event) => describeTeamActivity(event))).toStrictEqual([
      "Renamed “A” to “C”",
      "Assigned Acme",
    ]);
  });

  it("leaves out a run of renames that ends on the name it began with", () => {
    const feed = condenseTeamActivity([
      renamed(ada, "A x", "A"),
      renamed(ada, "A", "A x"),
      assigned("Acme"),
    ]);

    expect(feed.map((event) => describeTeamActivity(event))).toStrictEqual([
      "Assigned Acme",
    ]);
  });

  it("keeps renames apart when someone else made them or something came between", () => {
    const feed = condenseTeamActivity([
      renamed(ada, "C", "D"),
      renamed(ben, "B", "C"),
      assigned("Acme"),
      renamed(ben, "A", "B"),
    ]);

    expect(feed.map((event) => describeTeamActivity(event))).toStrictEqual([
      "Renamed “C” to “D”",
      "Renamed “B” to “C”",
      "Assigned Acme",
      "Renamed “A” to “B”",
    ]);
  });
});
