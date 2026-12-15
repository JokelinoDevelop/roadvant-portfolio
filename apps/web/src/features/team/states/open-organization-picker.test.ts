import { afterEach, describe, expect, it, vi } from "vitest";

import { openOrganizationPicker } from "./open-organization-picker";

describe(openOrganizationPicker, () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("clicks the existing organization picker trigger", () => {
    let wasClicked = false;

    const pickerTrigger = {
      click: () => {
        wasClicked = true;
      },
    };

    vi.stubGlobal("document", {
      querySelector: (selector: string) =>
        selector === "[data-organization-picker-trigger]"
          ? pickerTrigger
          : null,
    });

    openOrganizationPicker();

    expect(wasClicked).toBeTruthy();
  });
});
