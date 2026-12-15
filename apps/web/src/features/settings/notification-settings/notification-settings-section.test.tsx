import { NotificationPreferences } from "@roadvant/api-client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { NotificationSettingsSection } from "./notification-settings-section";

function sdkResult<T>(data: T) {
  return {
    data,
    request: new Request("http://localhost"),
    response: new Response(),
  };
}

const preferences = [
  { kind: "request_declined" as const, inApp: true, email: true },
  { kind: "running_late" as const, inApp: true, email: true },
];

const weekdayHours = {
  enabled: false,
  startMinute: 480,
  endMinute: 1080,
  days: [1, 2, 3, 4, 5],
};

function settings(
  overrides: Partial<{ emailHours: typeof weekdayHours }> = {}
) {
  return {
    data: preferences,
    emailHours: weekdayHours,
    timeZone: "America/Chicago",
    ...overrides,
  };
}

function renderSection() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  render(
    <QueryClientProvider client={queryClient}>
      <NotificationSettingsSection organizationId="organization-1" />
    </QueryClientProvider>
  );
}

describe("notification settings", () => {
  afterEach(() => vi.restoreAllMocks());

  it("turns a kind's email off with its inbox and saves both", async () => {
    vi.spyOn(NotificationPreferences, "get").mockResolvedValue(
      sdkResult(settings())
    );

    const update = vi
      .spyOn(NotificationPreferences, "update")
      .mockResolvedValue(
        sdkResult({
          ...settings(),
          data: [
            preferences[0],
            { kind: "running_late" as const, inApp: false, email: false },
          ],
        })
      );

    renderSection();

    await userEvent.click(
      await screen.findByRole("switch", { name: "Running late in the inbox" })
    );

    const email = screen.getByRole("switch", {
      name: "Running late by email",
    });

    expect(email).not.toBeChecked();
    expect(email).toHaveAttribute("aria-disabled", "true");

    await userEvent.click(
      screen.getByRole("button", { name: "Save notification settings" })
    );

    await waitFor(() =>
      expect(update).toHaveBeenCalledWith(
        expect.objectContaining({
          body: {
            preferences: [
              preferences[0],
              { kind: "running_late", inApp: false, email: false },
            ],
            emailHours: weekdayHours,
          },
        })
      )
    );
  });

  it("pauses email outside the chosen hours and days", async () => {
    vi.spyOn(NotificationPreferences, "get").mockResolvedValue(
      sdkResult(settings())
    );

    const saved = {
      enabled: true,
      startMinute: 480,
      endMinute: 1080,
      days: [1, 2, 3, 4, 5, 6],
    };

    const update = vi
      .spyOn(NotificationPreferences, "update")
      .mockResolvedValue(sdkResult(settings({ emailHours: saved })));

    renderSection();

    await userEvent.click(
      await screen.findByText("Pause emails outside working hours")
    );

    await userEvent.click(screen.getByRole("button", { name: "Saturday" }));

    await userEvent.click(
      screen.getByRole("button", { name: "Save notification settings" })
    );

    await waitFor(() =>
      expect(update).toHaveBeenCalledWith(
        expect.objectContaining({
          body: { preferences, emailHours: saved },
        })
      )
    );
  });

  it("does not save working hours without a day", async () => {
    vi.spyOn(NotificationPreferences, "get").mockResolvedValue(
      sdkResult(
        settings({ emailHours: { ...weekdayHours, enabled: true, days: [1] } })
      )
    );

    const update = vi.spyOn(NotificationPreferences, "update");

    renderSection();

    await userEvent.click(
      await screen.findByRole("button", { name: "Monday" })
    );

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Choose at least one day."
    );

    await userEvent.click(
      screen.getByRole("button", { name: "Save notification settings" })
    );

    expect(update).not.toHaveBeenCalled();
  });
});
