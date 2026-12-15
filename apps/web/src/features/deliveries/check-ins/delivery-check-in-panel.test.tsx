import {
  DeliveryActivity,
  DeliveryCheckIns,
  Deliveries,
} from "@roadvant/api-client";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { deliveriesKeys } from "../deliveries.queries";
import type { DeliveryDetail } from "../deliveries.types";
import { createActivityFixture } from "../shared/testing/activity-fixture";
import { createDeliveryFixture } from "../shared/testing/delivery-fixture";
import { renderDeliveryRoute } from "../shared/testing/render-delivery-route";
import type { CheckIn } from "./check-in-status";

function response<Data>(data: Data) {
  return {
    data,
    request: new Request("http://localhost"),
    response: new Response(),
  };
}

const requestedAt = new Date(Date.now() - 60_000).toISOString();

const openCheckIn: CheckIn = {
  id: "8d5f5a52-3d3e-4b6e-9f6f-1e2a3b4c5d6e",
  trigger: "manual",
  state: "open",
  requestedAt,
  expiresAt: new Date(Date.now() + 9 * 60_000).toISOString(),
  answeredAt: null,
  answer: null,
  delayMinutes: null,
  note: null,
};

function loadOnTheRoad(latestCheckIn: CheckIn | null): DeliveryDetail {
  const delivery = createDeliveryFixture({
    status: "active",
    allowedActions: ["edit", "cancel", "record_stop_progress"],
    latestCheckIn,
  });

  return {
    ...delivery,
    currentRequest: delivery.currentRequest && {
      ...delivery.currentRequest,
      state: "accepted",
    },
  };
}

describe("driver check-in workflow", () => {
  beforeEach(() => {
    vi.spyOn(DeliveryActivity, "listActivity").mockResolvedValue(
      response(createActivityFixture())
    );

    vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  });

  afterEach(() => vi.restoreAllMocks());

  it("asks the driver, waits for the reply, and shows the answer when it arrives", async () => {
    const get = vi
      .spyOn(Deliveries, "get")
      .mockResolvedValueOnce(response(loadOnTheRoad(null)))
      .mockResolvedValueOnce(response(loadOnTheRoad(openCheckIn)));

    const request = vi
      .spyOn(DeliveryCheckIns, "request")
      .mockResolvedValue(response(openCheckIn));

    const user = userEvent.setup();
    const { queryClient } = await renderDeliveryRoute();

    await user.click(
      await screen.findByRole("button", { name: "Request check-in" })
    );

    // Nothing reaches the driver until the question is confirmed.
    await user.click(screen.getByRole("button", { name: "Ask the driver" }));

    await waitFor(() =>
      expect(request).toHaveBeenCalledExactlyOnceWith({
        path: { id: "delivery-1" },
        throwOnError: true,
      })
    );

    await expect(
      screen.findByText(/Waiting for the driver's reply/u)
    ).resolves.toBeInTheDocument();

    // Nobody is asked twice: the button is back once the driver answers.
    expect(
      screen.queryByRole("button", { name: "Request check-in" })
    ).toBeNull();

    get.mockResolvedValueOnce(
      response(
        loadOnTheRoad({
          ...openCheckIn,
          state: "answered",
          answeredAt: new Date().toISOString(),
          answer: "stopped_traffic",
          delayMinutes: 30,
          note: "Accident on I-35",
        })
      )
    );

    await queryClient.invalidateQueries({
      queryKey: deliveriesKeys.detail("organization-1", "delivery-1"),
    });

    await expect(
      screen.findByText("Stuck in traffic, about 30 min late")
    ).resolves.toBeInTheDocument();

    expect(screen.getByText("“Accident on I-35”")).toBeInTheDocument();
    expect(screen.queryByText(/Waiting for the driver's reply/u)).toBeNull();
  });
});
