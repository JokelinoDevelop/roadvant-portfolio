import { describe, expect, it } from "vitest";

import { toCsv } from "./csv";

describe(toCsv, () => {
  it("quotes separators and quotes, and writes instants and structures readably", () => {
    expect(
      toCsv(
        ["name", "note", "at", "tags", "empty"],
        [
          {
            name: 'Acme, "East"',
            note: "line one\nline two",
            at: new Date("2026-11-17T08:00:00Z"),
            tags: ["a", "b"],
            empty: null,
          },
        ]
      )
    ).toBe(
      'name,note,at,tags,empty\r\n"Acme, ""East""","line one\nline two",2026-11-17T08:00:00.000Z,"[""a"",""b""]",\r\n'
    );
  });

  it("defuses text a spreadsheet would run as a formula", () => {
    expect(toCsv(["value"], [{ value: "=HYPERLINK(1)" }])).toBe(
      "value\r\n'=HYPERLINK(1)\r\n"
    );
  });
});
