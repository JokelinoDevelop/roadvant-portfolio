import { describe, expect, it } from "vitest";

import { toThreadItems } from "./thread-items";

const DRIVER = { id: "driver" };
const BROKER = { id: "broker" };

function message(id: string, sender: { id: string }, createdAt: string) {
  return { createdAt, id, sender };
}

/** Each item as a short string: "day:Today", "a[start,end]". */
function layout(items: ReturnType<typeof toThreadItems>) {
  return items.map((item) =>
    item.kind === "day"
      ? `day:${item.label}`
      : `${item.key}[${[item.startsGroup && "start", item.endsGroup && "end"]
          .filter(Boolean)
          .join(",")}]`
  );
}

const NOW = new Date("2026-11-12T18:00:00Z");

describe("thread items", () => {
  it("groups one sender's run and starts a new run on a sender change", () => {
    const items = toThreadItems(
      [
        message("a", DRIVER, "2026-11-12T15:00:00Z"),
        message("b", DRIVER, "2026-11-12T15:02:00Z"),
        message("c", DRIVER, "2026-11-12T15:04:00Z"),
        message("d", BROKER, "2026-11-12T15:05:00Z"),
      ],
      "UTC",
      NOW
    );

    expect(layout(items)).toStrictEqual([
      "day:Today",
      "a[start]",
      "b[]",
      "c[end]",
      "d[start,end]",
    ]);
  });

  it("starts a new run after a pause of more than five minutes", () => {
    const items = toThreadItems(
      [
        message("a", DRIVER, "2026-11-12T15:00:00Z"),
        message("b", DRIVER, "2026-11-12T15:05:00Z"),
        message("c", DRIVER, "2026-11-12T15:10:01Z"),
      ],
      "UTC",
      NOW
    );

    expect(layout(items)).toStrictEqual([
      "day:Today",
      "a[start]",
      "b[end]",
      "c[start,end]",
    ]);
  });

  it("divides days in the given zone and splits a run at midnight", () => {
    // 23:58 and 00:01 in Chicago, three minutes apart.
    const items = toThreadItems(
      [
        message("old", BROKER, "2025-12-31T15:00:00Z"),
        message("a", DRIVER, "2026-11-11T05:58:00Z"),
        message("b", DRIVER, "2026-11-11T06:01:00Z"),
        message("c", DRIVER, "2026-11-12T06:01:00Z"),
      ],
      "America/Chicago",
      NOW
    );

    expect(layout(items)).toStrictEqual([
      "day:Dec 31, 2025",
      "old[start,end]",
      "day:Nov 10",
      "a[start,end]",
      "day:Yesterday",
      "b[start,end]",
      "day:Today",
      "c[start,end]",
    ]);
  });
});
