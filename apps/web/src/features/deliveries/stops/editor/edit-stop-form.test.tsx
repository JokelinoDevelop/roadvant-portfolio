import { Stops } from "@roadvant/api-client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createDeliveryFixture } from "../../shared/testing/delivery-fixture";
import { EditStopForm } from "./edit-stop-form";

describe("edit stop form", () => {
  afterEach(() => vi.restoreAllMocks());

  // An unchanged local time in a daylight-saving overlap must use the opening
  // stop's saved instant, even if new props remove that appointment.
  it("saves unrelated edits against the opening appointment snapshot after props change", async () => {
    const delivery = createDeliveryFixture({ currentRequest: null });
    const [firstStop] = delivery.stops;

    if (!firstStop) {
      throw new Error("Missing stop fixture");
    }

    const stop = {
      ...firstStop,
      timeZone: "America/New_York",
      appointmentStart: "2026-11-01T05:30:00Z",
      appointmentEnd: "2026-11-01T07:30:00Z",
    };

    const update = vi.spyOn(Stops, "updateStop").mockResolvedValue({
      data: delivery,
      request: new Request("http://localhost"),
      response: new Response(),
    });

    const queryClient = new QueryClient();
    const onSuccess = vi.fn<() => void>();

    const props = {
      delivery,
      onSuccess,
      onCancel: vi.fn<() => void>(),
      onDirtyChange: vi.fn<(dirty: boolean) => void>(),
      onPendingChange: vi.fn<(pending: boolean) => void>(),
    };

    const user = userEvent.setup();

    const { rerender } = render(
      <QueryClientProvider client={queryClient}>
        <EditStopForm {...props} stop={stop} />
      </QueryClientProvider>
    );

    await user.type(
      screen.getByRole("textbox", { name: "Instructions" }),
      "Updated"
    );

    rerender(
      <QueryClientProvider client={queryClient}>
        <EditStopForm
          {...props}
          stop={{ ...stop, appointmentStart: null, appointmentEnd: null }}
        />
      </QueryClientProvider>
    );

    await user.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() =>
      expect(update).toHaveBeenCalledWith({
        path: { id: delivery.id, stopId: stop.id },
        body: { instructions: "Updated" },
        throwOnError: true,
      })
    );

    expect(onSuccess).toHaveBeenCalledOnce();
    queryClient.clear();
  });
});
