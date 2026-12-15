import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { useTimeZoneGroups } from "./use-time-zone-options";

function valuesOf(groups: ReturnType<typeof useTimeZoneGroups>) {
  return groups.flatMap(({ items }) => items);
}

describe("stop time zone options", () => {
  it("keeps distinct zones selectable even when they share current offsets", () => {
    const { result } = renderHook(() => useTimeZoneGroups(""));

    expect(valuesOf(result.current)).toStrictEqual(
      expect.arrayContaining(["America/New_York", "America/Detroit", "UTC"])
    );
  });

  it("offers a saved alias as it was saved, first, without normalizing it", () => {
    const { result, rerender } = renderHook(
      ({ savedZone }) => useTimeZoneGroups(savedZone),
      { initialProps: { savedZone: "US/Eastern" } }
    );

    expect(result.current[0]).toMatchObject({ value: "Suggested" });
    expect(result.current[0]?.items[0]).toBe("US/Eastern");

    rerender({ savedZone: "Europe/Skopje" });

    expect(result.current[0]?.items[0]).toBe("Europe/Skopje");
    expect(valuesOf(result.current)).not.toContain("US/Eastern");
  });

  it("lists each zone once", () => {
    const { result } = renderHook(() => useTimeZoneGroups("America/Chicago"));
    const values = valuesOf(result.current);

    expect(new Set(values).size).toBe(values.length);
  });
});
