import { describe, expect, it } from "vitest";

import { listViewQuery } from "./delivery-list-views";

const now = Date.parse("2026-11-10T17:00:00.000Z");

describe(listViewQuery, () => {
  it("computes Arriving next 4 h from the moment of the request", () => {
    expect(listViewQuery("arriving", now)).toStrictEqual({
      nextStopArrived: "false",
      nextStopFrom: "2026-11-10T16:00:00.000Z",
      nextStopTo: "2026-11-10T21:00:00.000Z",
      sortBy: "nextAppointment",
      view: "ongoing",
    });
  });

  it("leaves today's boundaries to the API and narrows by stop type", () => {
    expect(listViewQuery("today_pickups", now)).toStrictEqual({
      nextStopType: "pickup",
      sortBy: "nextAppointment",
      view: "today",
    });
  });

  it("sends a single status as a status filter", () => {
    expect(listViewQuery("awaiting_driver", now)).toStrictEqual({
      status: "awaiting_driver",
    });
  });
});
