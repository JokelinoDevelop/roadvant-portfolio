import { describe, expect, it } from "vitest";

import {
  isOnLoadAt,
  narrowSchedule,
  scheduleRange,
  scheduleRows,
} from "./schedule-grid";
import type { Schedule, ScheduledLoad } from "./schedule.queries";

const ZONE = "America/Chicago";

function load(
  loadNumber: string,
  startAt: string,
  endAt: string,
  assignment: ScheduledLoad["assignment"]
): ScheduledLoad {
  return {
    assignment,
    customer: { id: "customer-1", name: "Acme Logistics" },
    destination: null,
    endAt,
    id: loadNumber,
    lateness: null,
    loadNumber,
    origin: null,
    startAt,
    status: "active",
  };
}

const maya = {
  kind: "driver",
  rosterDriverId: "driver-maya",
  state: "confirmed",
} as const;

const drivers = [
  { id: "driver-jamal", name: "Jamal Reed" },
  { id: "driver-maya", name: "Maya Patel" },
];

function schedule(data: ScheduledLoad[]): Schedule {
  return { data, drivers, timeZone: ZONE };
}

function lanesOf(rows: ReturnType<typeof scheduleRows>, key: string) {
  return rows
    .find((row) => row.key === key)
    ?.lanes.map((lane) => lane.map((bar) => bar.load.loadNumber));
}

describe(scheduleRange, () => {
  it("measures each day, so the day the clocks go back is wider", () => {
    // Daylight saving ends in Chicago on Sunday 1 November 2026: 25 hours.
    const { columns } = scheduleRange("2026-10-29", "week", ZONE);
    const widths = columns.map(({ widthPercent }) => widthPercent);
    const [ordinary] = widths;

    expect(columns.map(({ day }) => day)).toStrictEqual([
      "2026-10-29",
      "2026-10-30",
      "2026-10-31",
      "2026-11-01",
      "2026-11-02",
      "2026-11-03",
      "2026-11-04",
    ]);

    expect(widths[3]).toBeCloseTo(((ordinary ?? 0) * 25) / 24, 6);
    expect(widths.reduce((sum, width) => sum + width, 0)).toBeCloseTo(100, 6);
  });

  it("cuts a day into three hours of the clock, the one holding the clock change longer", () => {
    // Sunday 1 November 2026 in Chicago: 1 AM comes twice.
    const { columns } = scheduleRange("2026-11-01", "day", ZONE);

    const hour = new Intl.DateTimeFormat("en-US", {
      hour: "numeric",
      timeZone: ZONE,
    });

    expect(columns.map(({ startMs }) => hour.format(startMs))).toStrictEqual([
      "12 AM",
      "3 AM",
      "6 AM",
      "9 AM",
      "12 PM",
      "3 PM",
      "6 PM",
      "9 PM",
    ]);

    // Four hours of twenty-five, then three.
    expect(columns[0]?.widthPercent).toBeCloseTo((4 / 25) * 100, 6);
    expect(columns[1]?.widthPercent).toBeCloseTo((3 / 25) * 100, 6);
  });
});

describe(scheduleRows, () => {
  const range = scheduleRange("2026-12-07", "week", ZONE);

  it("lists loads without a driver first, then every roster driver, then outside drivers by name", () => {
    const rows = scheduleRows(
      schedule([
        load("L-1", "2026-12-08T14:00:00.000Z", "2026-12-09T14:00:00.000Z", {
          kind: "outside",
          name: "Swift Haulers",
        }),
        load("L-2", "2026-12-08T15:00:00.000Z", "2026-12-09T15:00:00.000Z", {
          kind: "outside",
          name: "Ace Transport",
        }),
        load("L-3", "2026-12-09T15:00:00.000Z", "2026-12-10T15:00:00.000Z", {
          kind: "unassigned",
        }),
      ]),
      range
    );

    // Jamal and Maya have nothing on: a free driver is what the page is for.
    expect(rows.map(({ name, lanes }) => [name, lanes.length])).toStrictEqual([
      ["Needs a driver", 1],
      ["Jamal Reed", 0],
      ["Maya Patel", 0],
      ["Ace Transport", 1],
      ["Swift Haulers", 1],
    ]);
  });

  it("puts a driver's overlapping loads on separate lanes and back-to-back ones on one", () => {
    const rows = scheduleRows(
      schedule([
        load(
          "L-1",
          "2026-12-07T14:00:00.000Z",
          "2026-12-08T20:00:00.000Z",
          maya
        ),
        // Starts while L-1 is still on the road: a double booking.
        load(
          "L-2",
          "2026-12-08T12:00:00.000Z",
          "2026-12-09T20:00:00.000Z",
          maya
        ),
        load(
          "L-3",
          "2026-12-10T14:00:00.000Z",
          "2026-12-11T20:00:00.000Z",
          maya
        ),
      ]),
      range
    );

    expect(lanesOf(rows, "driver:driver-maya")).toStrictEqual([
      ["L-1", "L-3"],
      ["L-2"],
    ]);
  });

  it("clips a load that began before the week and drops one that is over", () => {
    const rows = scheduleRows(
      schedule([
        load(
          "OVER",
          "2026-12-01T14:00:00.000Z",
          "2026-12-03T20:00:00.000Z",
          maya
        ),
        load(
          "RUNNING",
          "2026-12-05T14:00:00.000Z",
          "2026-12-09T06:00:00.000Z",
          maya
        ),
      ]),
      range
    );

    const [[bar] = []] =
      rows.find((row) => row.key === "driver:driver-maya")?.lanes ?? [];

    expect(lanesOf(rows, "driver:driver-maya")).toStrictEqual([["RUNNING"]]);
    expect(bar).toMatchObject({ leftPercent: 0, startsBefore: true });
    // Monday and Tuesday of seven days.
    expect(bar?.widthPercent).toBeCloseTo((2 / 7) * 100, 6);
  });

  it("keeps room for a short load's label, with its bar as long as its time", () => {
    const rows = scheduleRows(
      schedule([
        // Six hours from the first midnight shown (06:00Z in Chicago).
        load(
          "SHORT",
          "2026-12-07T06:00:00.000Z",
          "2026-12-07T12:00:00.000Z",
          maya
        ),
        // Six hours that end with the week: the label goes to its left.
        load(
          "LAST",
          "2026-12-14T00:00:00.000Z",
          "2026-12-14T06:00:00.000Z",
          maya
        ),
      ]),
      range
    );

    const [short, last] =
      rows.find((row) => row.key === "driver:driver-maya")?.lanes[0] ?? [];

    const sixHours = (6 / (7 * 24)) * 100;

    expect(short).toMatchObject({ blockLeftPercent: 0, leftPercent: 0 });
    expect(short?.widthPercent).toBeGreaterThan(sixHours);

    expect(
      ((short?.blockWidthPercent ?? 0) * (short?.widthPercent ?? 0)) / 100
    ).toBeCloseTo(sixHours, 6);

    expect((last?.leftPercent ?? 0) + (last?.widthPercent ?? 0)).toBeCloseTo(
      100,
      6
    );

    expect(
      (last?.blockLeftPercent ?? 0) + (last?.blockWidthPercent ?? 0)
    ).toBeCloseTo(100, 6);
  });
});

describe(isOnLoadAt, () => {
  const range = scheduleRange("2026-12-07", "week", ZONE);
  const now = Date.parse("2026-12-08T18:00:00.000Z");

  function mayaRow(data: ScheduledLoad[]) {
    const row = scheduleRows(schedule(data), range).find(
      ({ key }) => key === "driver:driver-maya"
    );

    if (!row) {
      throw new Error("Maya has no row");
    }

    return row;
  }

  it("keeps a driver on a load that is on the road past its last window", () => {
    // The API ends such a load at the moment it answered, just before now.
    const row = mayaRow([
      load("L-1", "2026-12-07T14:00:00.000Z", "2026-12-08T17:59:00.000Z", maya),
    ]);

    expect(isOnLoadAt(row, now)).toBeTruthy();
  });

  it("leaves a driver free before a load starts, after it is delivered and while only asked", () => {
    const later = load(
      "L-1",
      "2026-12-09T14:00:00.000Z",
      "2026-12-10T14:00:00.000Z",
      maya
    );

    const delivered = {
      ...load(
        "L-2",
        "2026-12-07T14:00:00.000Z",
        "2026-12-08T12:00:00.000Z",
        maya
      ),
      status: "completed" as const,
    };

    const asked = {
      ...load("L-3", "2026-12-08T14:00:00.000Z", "2026-12-09T14:00:00.000Z", {
        ...maya,
        state: "offered",
      }),
      status: "awaiting_driver" as const,
    };

    expect(isOnLoadAt(mayaRow([delivered, asked, later]), now)).toBeFalsy();
  });
});

describe(narrowSchedule, () => {
  const range = scheduleRange("2026-12-07", "week", ZONE);

  const loads = [
    load("L-1", "2026-12-08T14:00:00.000Z", "2026-12-09T14:00:00.000Z", maya),
    load("L-2", "2026-12-08T15:00:00.000Z", "2026-12-09T15:00:00.000Z", {
      kind: "unassigned",
    }),
  ];

  function rowsFor(narrowing: Parameters<typeof narrowSchedule>[1]) {
    return scheduleRows(
      narrowSchedule(schedule(loads), narrowing),
      range,
      true
    ).map(({ name, lanes }) => [name, lanes.flat().length]);
  }

  it("finds a load by its number and a driver, free or not, by name", () => {
    expect(rowsFor({ search: "l-2" })).toStrictEqual([["Needs a driver", 1]]);
    expect(rowsFor({ search: "maya" })).toStrictEqual([["Maya Patel", 1]]);
    expect(rowsFor({ search: "JAMAL" })).toStrictEqual([["Jamal Reed", 0]]);
  });

  it("keeps one driver's row alone, and only drivers with a load of the customer", () => {
    expect(
      rowsFor({ rosterDriverId: "driver-jamal", search: "" })
    ).toStrictEqual([["Jamal Reed", 0]]);

    // The API already sent this customer's loads alone.
    expect(rowsFor({ customerId: "customer-1", search: "" })).toStrictEqual([
      ["Needs a driver", 1],
      ["Maya Patel", 1],
    ]);
  });
});
