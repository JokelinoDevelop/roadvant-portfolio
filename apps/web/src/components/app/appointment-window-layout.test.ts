import { describe, expect, it } from "vitest";

import { appointmentWindowLayout } from "./appointment-window-layout";

const HOUR_MS = 60 * 60_000;
const DAY_MS = 24 * HOUR_MS;
const start = Date.parse("2026-11-25T14:00:00Z");
const end = start + 2 * HOUR_MS;

function positionsOf(labels: { position: number }[]) {
  return labels.map(({ position }) => position);
}

describe("appointmentWindowLayout", () => {
  it("labels both ends of a window around now and keeps every mark inside the bar", () => {
    const layout = appointmentWindowLayout({
      arrivalMs: start + HOUR_MS,
      endMs: end,
      nowMs: start - HOUR_MS,
      startMs: start,
    });

    expect(layout.labels.map(({ kind }) => kind)).toStrictEqual([
      "start",
      "end",
    ]);
    expect(layout.now).toMatchObject({ clamped: false });
    expect(layout.now?.position).toBeGreaterThan(0);
    expect(layout.band.left).toBeGreaterThan(layout.now?.position ?? 100);
    expect(layout.showDates).toBe(false);
  });

  it("keeps a window weeks old wide, holds Now at the end and prints one dated label", () => {
    const layout = appointmentWindowLayout({
      arrivalMs: null,
      endMs: end,
      nowMs: end + 29 * DAY_MS,
      startMs: start,
    });

    expect(layout.now).toStrictEqual({ clamped: true, position: 100 });
    expect(layout.band.width).toBeGreaterThan(40);
    expect(layout.showDates).toBe(true);

    for (const label of layout.labels) {
      expect(label.position).toBeGreaterThanOrEqual(0);
      expect(label.position).toBeLessThanOrEqual(100);
    }

    const positions = positionsOf(layout.labels);

    expect(new Set(positions).size).toBe(positions.length);
  });

  it("holds Now at the start for a window days ahead", () => {
    const layout = appointmentWindowLayout({
      arrivalMs: null,
      endMs: end,
      nowMs: start - 3 * DAY_MS,
      startMs: start,
    });

    expect(layout.now).toStrictEqual({ clamped: true, position: 0 });
    expect(layout.showDates).toBe(false);
  });

  it("merges start and end into one label when the window is too short to label apart", () => {
    // Now a little under six hours on stretches the axis around a 10-minute window.
    const shortEnd = start + 10 * 60_000;

    const layout = appointmentWindowLayout({
      arrivalMs: null,
      endMs: shortEnd,
      nowMs: shortEnd + 5 * HOUR_MS,
      startMs: start,
    });

    expect(layout.labels).toHaveLength(1);
    expect(layout.labels[0]?.kind).toBe("window");
  });

  it("leaves an arrival label to its dot when it would print over a window label", () => {
    const layout = appointmentWindowLayout({
      arrivalMs: end + 5 * 60_000,
      endMs: end,
      nowMs: start,
      startMs: start,
    });

    expect(layout.arrival).toMatchObject({ clamped: false });
    expect(layout.labels.map(({ kind }) => kind)).not.toContain("arrival");
  });

  it("labels an arrival well past the window beside the window labels", () => {
    const layout = appointmentWindowLayout({
      arrivalMs: end + 3 * HOUR_MS,
      endMs: end,
      nowMs: start,
      startMs: start,
    });

    expect(layout.labels.map(({ kind }) => kind)).toContain("arrival");

    const positions = positionsOf(layout.labels).toSorted((a, b) => a - b);

    for (let index = 1; index < positions.length; index += 1) {
      expect(
        (positions[index] ?? 0) - (positions[index - 1] ?? 0)
      ).toBeGreaterThanOrEqual(28);
    }
  });

  it("aligns a label near either end of the bar inward", () => {
    const layout = appointmentWindowLayout({
      arrivalMs: null,
      endMs: end,
      nowMs: end + 29 * DAY_MS,
      startMs: start,
    });

    const startLabel = layout.labels.find(({ kind }) => kind === "start");

    expect(startLabel?.align).toBe("start");
  });
});
