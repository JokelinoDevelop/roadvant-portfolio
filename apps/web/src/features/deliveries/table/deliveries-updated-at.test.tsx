import { QueryClientProvider } from "@tanstack/react-query";
import { screen } from "@testing-library/react";
import { act } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { organizationTimeZoneClient } from "@/features/organizations/test-utils/organization-time-zone-client";

import { DeliveriesUpdatedAt } from "./deliveries-updated-at";

describe(DeliveriesUpdatedAt, () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("hydrates on the organization's date, then shows a compact age that keeps counting", () => {
    const value = "2026-09-26T09:48:00Z";

    const element = (
      <QueryClientProvider
        client={organizationTimeZoneClient("America/Chicago")}
      >
        <DeliveriesUpdatedAt value={value} />
      </QueryClientProvider>
    );

    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-09-26T09:59:59Z"));
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    const hydrationErrors: unknown[] = [];
    const container = document.createElement("div");
    let root: ReturnType<typeof hydrateRoot> | undefined;

    try {
      container.innerHTML = renderToString(element);
      document.body.append(container);
      // The server never renders clock-relative text.
      expect(container.textContent).toBe("Sep 26, 2026");

      vi.advanceTimersByTime(1000);

      act(() => {
        root = hydrateRoot(container, element, {
          onRecoverableError: (error) => hydrationErrors.push(error),
        });
      });

      expect([hydrationErrors, container.textContent]).toStrictEqual([
        [],
        "12m",
      ]);

      act(() => {
        // The trigger stays keyboard reachable, so the exact time is available
        // without a pointer.
        container.querySelector("button")?.focus();
        vi.advanceTimersByTime(100);
      });

      // The exact time is read in the organization's zone, labelled with it.
      expect(screen.getByText("Sep 26, 2026, 4:48 AM CDT")).toBeInTheDocument();

      act(() => {
        vi.advanceTimersByTime(60_000);
      });

      expect(container.textContent).toContain("13m");

      act(() => {
        root?.unmount();
      });

      root = undefined;
    } finally {
      if (root) {
        act(() => root?.unmount());
      }

      container.remove();
      vi.unstubAllGlobals();
      vi.useRealTimers();
    }
  });
});
