import { describe, expect, it } from "vitest";

import { boardTabCount, boardTabOf, mapBoardView } from "./dispatch-tabs";

describe(boardTabOf, () => {
  it("keeps a filter under the tab it narrows", () => {
    expect(boardTabOf("today_pickups")).toBe("today");
    expect(boardTabOf("arriving")).toBe("ongoing");
    expect(boardTabOf("cancelled")).toBe("history");
    expect(boardTabOf("snoozed")).toBe("attention");
    expect(boardTabOf("draft")).toBe("unassigned");
  });

  it("has no tab for every load at once", () => {
    expect(boardTabOf("all")).toBeNull();
  });
});

describe(mapBoardView, () => {
  it("shows Active for views whose loads have no truck", () => {
    expect(mapBoardView("unassigned")).toBe("ongoing");
    expect(mapBoardView("history")).toBe("ongoing");
    expect(mapBoardView("closeout")).toBe("ongoing");
  });

  it("keeps a view the map has a tab for, filter included", () => {
    expect(mapBoardView("attention")).toBe("attention");
    expect(mapBoardView("today_drops")).toBe("today_drops");
  });
});

describe(boardTabCount, () => {
  const meta = {
    attentionCount: 6,
    closeOutCount: 3,
    page: 1,
    pageCount: 1,
    pageSize: 50,
    snoozedCount: 1,
    statusCounts: { active: 3, awaiting_driver: 2, completed: 7, draft: 1 },
    today: { drops: 1, late: 0, onSite: 2, pickups: 3 },
    total: 5,
  };

  const active = { search: "", status: "ongoing" } as const;

  it("adds up the statuses and next stops each tab lists", () => {
    const tabs = [
      "attention",
      "unassigned",
      "closeout",
      "history",
      "today",
      "on_site",
    ] as const;

    // A load still being planned counts as one without a driver.
    expect(
      tabs.map((tab) => boardTabCount(tab, { meta, search: active }))
    ).toStrictEqual([6, 3, 3, 7, 4, 2]);
  });

  it("shows the open tab's own total", () => {
    expect(
      boardTabCount("today", {
        meta,
        search: { search: "acme", status: "today" },
      })
    ).toBe(5);
  });

  it("shows no number for today's tabs while a search or driver narrows the list", () => {
    const searching = { meta, search: { ...active, search: "acme" } };

    const oneDriver = {
      meta,
      search: { ...active, rosterDriverId: "driver-1" },
    };

    expect(boardTabCount("today", searching)).toBeUndefined();
    expect(boardTabCount("on_site", oneDriver)).toBeUndefined();
    // The status counts follow the search, so they stay.
    expect(boardTabCount("history", searching)).toBe(7);
  });

  it("shows only the open tab's number while a day narrows the list", () => {
    const oneDay = { meta, search: { ...active, day: "2026-12-04" } };

    expect(boardTabCount("ongoing", oneDay)).toBe(5);
    expect(boardTabCount("attention", oneDay)).toBeUndefined();
    expect(boardTabCount("unassigned", oneDay)).toBeUndefined();
  });
});
