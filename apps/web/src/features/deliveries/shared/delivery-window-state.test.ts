import { describe, expect, it } from "vitest";

import {
  appointmentTiming,
  deliveryWindowState,
} from "./delivery-window-state";
import type { WindowStop } from "./delivery-window-state";

const now = Date.parse("2026-11-10T17:20:00.000Z"); // 11:20 AM in Chicago

function stop(overrides: Partial<WindowStop>): WindowStop {
  return {
    appointmentEnd: null,
    appointmentStart: null,
    arrivedAt: null,
    departedAt: null,
    timeZone: "America/Chicago",
    ...overrides,
  };
}

const minutesFromNow = (minutes: number) =>
  new Date(now + minutes * 60_000).toISOString();

describe(deliveryWindowState, () => {
  it("is open from exactly the start until exactly the end", () => {
    expect(
      deliveryWindowState(
        stop({
          appointmentEnd: minutesFromNow(40),
          appointmentStart: minutesFromNow(0),
        }),
        now
      )
    ).toMatchObject({ label: "Window open · 40 m left", tone: "open" });

    expect(
      deliveryWindowState(
        stop({
          appointmentEnd: minutesFromNow(0),
          appointmentStart: minutesFromNow(-120),
        }),
        now
      )
    ).toMatchObject({ label: "Window open · 0 m left", tone: "open" });
  });

  it("is late as soon as the end has passed without an arrival", () => {
    expect(
      deliveryWindowState(
        stop({
          appointmentEnd: minutesFromNow(-35),
          appointmentStart: minutesFromNow(-165),
        }),
        now
      )
    ).toMatchObject({ label: "Late 35 m", tone: "late" });
  });

  it("counts time on site after an arrival without a departure, even past the window", () => {
    expect(
      deliveryWindowState(
        stop({
          appointmentEnd: minutesFromNow(-10),
          arrivedAt: minutesFromNow(-38),
        }),
        now
      )
    ).toMatchObject({ label: "On site 38 m", tone: "onsite" });
  });

  it("handles start-only and end-only windows", () => {
    expect(
      deliveryWindowState(stop({ appointmentStart: minutesFromNow(-5) }), now)
    ).toMatchObject({ label: "Window open", tone: "open" });

    expect(
      deliveryWindowState(stop({ appointmentStart: minutesFromNow(81) }), now)
    ).toMatchObject({ label: "in 1 h 21 m", tone: "soon" });

    expect(
      deliveryWindowState(stop({ appointmentEnd: minutesFromNow(90) }), now)
    ).toMatchObject({ label: "Window open · 1 h 30 m left", tone: "open" });

    expect(
      deliveryWindowState(stop({ appointmentEnd: minutesFromNow(-1) }), now)
    ).toMatchObject({ label: "Late 1 m", tone: "late" });
  });

  it("switches to days once a late stop is two days overdue", () => {
    expect(
      deliveryWindowState(
        stop({ appointmentEnd: minutesFromNow(-47 * 60) }),
        now
      )
    ).toMatchObject({ label: "Late 47 h" });

    expect(
      deliveryWindowState(
        stop({ appointmentEnd: minutesFromNow(-50 * 60) }),
        now
      )
    ).toMatchObject({ label: "Late 2 d" });
  });

  it("reports an unscheduled stop without a bar", () => {
    expect(deliveryWindowState(stop({}), now)).toStrictEqual({
      bar: null,
      label: "Not scheduled",
      tone: "unscheduled",
    });
  });

  it("is soon within 8 hours and later beyond, with the day in the stop's zone", () => {
    expect(
      deliveryWindowState(stop({ appointmentStart: minutesFromNow(480) }), now)
    ).toMatchObject({ label: "in 8 h", tone: "soon" });

    // 8 h 1 m from 11:20 AM is 7:21 PM the same Chicago day.
    expect(
      deliveryWindowState(stop({ appointmentStart: minutesFromNow(481) }), now)
    ).toMatchObject({ label: "Today", tone: "later" });

    // 12:40 AM tomorrow in Chicago, still today in UTC: crosses local midnight.
    expect(
      deliveryWindowState(stop({ appointmentStart: minutesFromNow(800) }), now)
    ).toMatchObject({ label: "Tomorrow", tone: "later" });
  });

  it("reads a zone this browser does not know as UTC instead of throwing", () => {
    // 6:40 AM tomorrow in UTC, 800 minutes ahead.
    expect(
      deliveryWindowState(
        stop({
          appointmentStart: minutesFromNow(800),
          timeZone: "Mars/Olympus_Mons",
        }),
        now
      )
    ).toMatchObject({ label: "Tomorrow", tone: "later" });
  });

  it("marks windows beyond the 20-hour span instead of drawing them", () => {
    const state = deliveryWindowState(
      stop({ appointmentStart: minutesFromNow(21 * 60) }),
      now
    );

    expect(state.bar).toStrictEqual({
      beyond: true,
      nowPercent: expect.closeTo(100 / 6),
    });
  });

  it("places the window segment relative to now on the 24-hour span", () => {
    const state = deliveryWindowState(
      stop({
        appointmentEnd: minutesFromNow(240),
        appointmentStart: minutesFromNow(120),
      }),
      now
    );

    expect(state.bar).toStrictEqual({
      beyond: false,
      nowPercent: expect.closeTo(100 / 6),
      startPercent: expect.closeTo(25),
      widthPercent: expect.closeTo(100 / 12),
    });
  });

  it("keeps durations exact across a DST change", () => {
    const beforeFallBack = Date.parse("2026-11-01T05:30:00.000Z"); // 12:30 AM CDT

    expect(
      deliveryWindowState(
        stop({ appointmentStart: "2026-11-01T09:00:00.000Z" }), // 3:00 AM CST
        beforeFallBack
      )
    ).toMatchObject({ label: "in 3 h 30 m", tone: "soon" });
  });
});

describe(appointmentTiming, () => {
  const window = {
    appointmentEnd: minutesFromNow(60),
    appointmentStart: minutesFromNow(0),
  };

  it("is on time anywhere inside the window, inclusive", () => {
    expect(appointmentTiming(window, now)?.tone).toBe("on_time");
    expect(appointmentTiming(window, now + 60 * 60_000)?.tone).toBe("on_time");
  });

  it("reports how early or late an instant outside the window is", () => {
    expect(appointmentTiming(window, now - 12 * 60_000)).toStrictEqual({
      label: "12 m early",
      tone: "early",
    });

    expect(appointmentTiming(window, now + 95 * 60_000)).toStrictEqual({
      label: "35 m late",
      tone: "late",
    });
  });

  it("has nothing to compare against without a window", () => {
    expect(
      appointmentTiming({ appointmentEnd: null, appointmentStart: null }, now)
    ).toBeNull();
  });
});
