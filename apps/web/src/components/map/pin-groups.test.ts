import { describe, expect, it } from "vitest";

import { groupPins } from "./pin-groups";

describe(groupPins, () => {
  it("joins pins that would cover each other and leaves the rest alone", () => {
    expect(
      groupPins([
        { id: "gary-1", x: 400, y: 200 },
        { id: "dallas", x: 300, y: 420 },
        // Same home base as the first.
        { id: "gary-2", x: 400, y: 200 },
        // Close sideways, but a pin's height further down.
        { id: "chicago", x: 405, y: 230 },
        { id: "gary-3", x: 410, y: 212 },
      ])
    ).toStrictEqual([["gary-1", "gary-2", "gary-3"], ["dallas"], ["chicago"]]);
  });

  it("measures from a group's first pin, so a chain does not swallow the map", () => {
    expect(
      groupPins([
        { id: "a", x: 0, y: 0 },
        { id: "b", x: 12, y: 0 },
        { id: "c", x: 24, y: 0 },
      ])
    ).toStrictEqual([["a", "b"], ["c"]]);
  });
});
