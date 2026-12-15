import { describe, expect, it } from "vitest";

import { onTimeTone } from "./on-time-tone";

describe(onTimeTone, () => {
  it("bands rates at 95% and 85%, and gives nothing measured no tone", () => {
    expect(onTimeTone(95)).toBe("good");
    expect(onTimeTone(94)).toBe("watch");
    expect(onTimeTone(85)).toBe("watch");
    expect(onTimeTone(84)).toBe("behind");
    expect(onTimeTone(null)).toBeNull();
  });
});
