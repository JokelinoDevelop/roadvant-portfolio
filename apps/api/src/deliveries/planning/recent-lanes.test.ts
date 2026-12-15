import { describe, expect, it } from "vitest";

import { groupRecentLanes } from "./recent-lanes";
import type { RecentLaneLoad } from "./recent-lanes";

const ONTARIO = {
  customerLocationId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  locationName: "Pacific Shelf Foods",
  city: "Ontario",
  region: "CA",
};

const PHOENIX = {
  customerLocationId: null,
  locationName: null,
  city: "Phoenix",
  region: "AZ",
};

const JOLIET = { ...PHOENIX, city: "Joliet", region: "IL" };

let sequence = 0;

function load(overrides: Partial<RecentLaneLoad> = {}): RecentLaneLoad {
  sequence += 1;

  return {
    deliveryId: `00000000-0000-4000-8000-${String(sequence).padStart(12, "0")}`,
    createdAt: new Date(Date.UTC(2026, 10, 30 - sequence)),
    rateCents: null,
    driverPayCents: null,
    rosterDriverId: null,
    rosterDriverName: null,
    pickup: ONTARIO,
    dropoff: PHOENIX,
    ...overrides,
  };
}

describe(groupRecentLanes, () => {
  it("puts the most used lane first and copies from its newest load", () => {
    const newest = load({ dropoff: JOLIET });
    const phoenix = [load(), load(), load()];
    const lanes = groupRecentLanes([newest, ...phoenix], true);

    expect(
      lanes.map((lane) => [lane.dropoff.city, lane.loadCount])
    ).toStrictEqual([
      ["Phoenix", 3],
      ["Joliet", 1],
    ]);

    expect(lanes[0]?.latestDeliveryId).toBe(phoenix[0]?.deliveryId);
  });

  it("matches a typed city regardless of case", () => {
    const lanes = groupRecentLanes(
      [
        load(),
        load({ dropoff: { ...PHOENIX, city: "PHOENIX", region: "az" } }),
      ],
      true
    );

    expect(lanes).toHaveLength(1);
  });

  it("names the driver who ran the lane most, and the median rate and pay", () => {
    const carter = {
      rosterDriverId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
      rosterDriverName: "Daniel Carter",
    };

    const okafor = {
      rosterDriverId: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
      rosterDriverName: "J. Okafor",
    };

    const [lane] = groupRecentLanes(
      [
        load({ ...okafor, rateCents: 190_000, driverPayCents: 115_000 }),
        load({ ...carter, rateCents: 185_000, driverPayCents: 112_000 }),
        load({ ...carter, rateCents: 180_000, driverPayCents: 110_000 }),
      ],
      true
    );

    expect(lane).toMatchObject({
      usualDriver: { name: "Daniel Carter", runCount: 2 },
      rateCents: 185_000,
      driverPayCents: 112_000,
    });
  });

  it("leaves out rates and pay for members who cannot read rates", () => {
    const [lane] = groupRecentLanes(
      [
        load({
          rateCents: 185_000,
          driverPayCents: 112_000,
          rosterDriverId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
          rosterDriverName: "D",
        }),
      ],
      false
    );

    expect(lane).toMatchObject({ rateCents: null, driverPayCents: null });
  });
});
