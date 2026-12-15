import { describe, expect, it } from "vitest";

import { boardDayLabel, upcomingBoardDays } from "./board-days";

describe(upcomingBoardDays, () => {
  it("starts from tomorrow on the organization's calendar, not the browser's or UTC's", () => {
    // 03:30 UTC on 4 December is still the evening of the 3rd in Chicago.
    const now = Date.parse("2026-12-04T03:30:00.000Z");

    expect(upcomingBoardDays(now, "America/Chicago").slice(0, 3)).toStrictEqual(
      [
        { label: "Tomorrow", value: "2026-12-04" },
        { label: "Sat, Dec 5", value: "2026-12-05" },
        { label: "Sun, Dec 6", value: "2026-12-06" },
      ]
    );

    // The same instant is already the 4th in Tokyo.
    expect(upcomingBoardDays(now, "Asia/Tokyo")[0]).toStrictEqual({
      label: "Tomorrow",
      value: "2026-12-05",
    });
  });

  it("crosses a month and a year end", () => {
    const now = Date.parse("2026-12-31T18:00:00.000Z");

    expect(
      upcomingBoardDays(now, "America/Chicago").map(({ value }) => value)
    ).toStrictEqual([
      "2027-01-01",
      "2027-01-02",
      "2027-01-03",
      "2027-01-04",
      "2027-01-05",
      "2027-01-06",
    ]);
  });
});

describe(boardDayLabel, () => {
  const now = Date.parse("2026-12-03T18:00:00.000Z");

  it("names a day left in the URL after it has passed", () => {
    expect(boardDayLabel("2026-12-02", now, "America/Chicago")).toBe(
      "Yesterday"
    );

    expect(boardDayLabel("2026-11-20", now, "America/Chicago")).toBe(
      "Fri, Nov 20"
    );
  });

  it("gives the date alone before the client clock is known", () => {
    expect(boardDayLabel("2026-12-04", null, "America/Chicago")).toBe(
      "Fri, Dec 4"
    );
  });
});
