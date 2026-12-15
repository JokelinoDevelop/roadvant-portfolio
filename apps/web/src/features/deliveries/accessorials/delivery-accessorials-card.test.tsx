import {
  Accessorials,
  Deliveries,
  DeliveryActivity,
} from "@roadvant/api-client";
import type {
  AccessorialResponseDtoOutput,
  DeliveryAccessorialsResponseDtoOutput,
} from "@roadvant/api-client";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createActivityFixture } from "../shared/testing/activity-fixture";
import { createDeliveryFixture } from "../shared/testing/delivery-fixture";
import { renderDeliveryRoute } from "../shared/testing/render-delivery-route";

function response<T>(data: T) {
  return {
    data,
    request: new Request("http://localhost"),
    response: new Response(),
  };
}

const detention: DeliveryAccessorialsResponseDtoOutput["accessorials"][number] =
  {
    id: "detention-1",
    stopId: "stop-2",
    kind: "detention",
    party: "receivable",
    status: "pending",
    sourceAccessorialId: null,
    carrierId: null,
    carrierName: null,
    minutes: 90,
    rateCents: 6000,
    freeMinutes: 120,
    roundingMinutes: 15,
    ruleSource: "organization",
    waitStartedAt: "2026-09-24T14:00:00.000Z",
    waitEndedAt: "2026-09-24T17:30:00.000Z",
    amountCents: 9000,
    currency: "USD",
    paymentNote: null,
    note: null,
    adjustedAt: null,
    decidedAt: null,
    createdAt: "2026-09-24T17:30:00.000Z",
    decidedByName: null,
    receiptUrl: null,
  };

const accessorials: DeliveryAccessorialsResponseDtoOutput = {
  currentRules: {
    freeMinutes: 120,
    rateCents: 6000,
    roundingMinutes: 15,
    currency: "USD",
    source: "organization",
  },
  carrier: null,
  stops: [],
  accessorials: [detention],
  totals: { receivable: [{ currency: "USD", amountCents: 9000 }], payable: [] },
  urlsExpireAt: "2026-09-24T18:00:00.000Z",
};

function savedCharge(
  overrides: Partial<AccessorialResponseDtoOutput>
): AccessorialResponseDtoOutput {
  const { decidedByName: _name, receiptUrl: _url, ...charge } = detention;

  return { ...charge, ...overrides };
}

describe("delivery accessorials review", () => {
  beforeEach(() => {
    vi.spyOn(window, "scrollTo").mockImplementation(() => {});

    vi.spyOn(DeliveryActivity, "listActivity").mockResolvedValue(
      response(createActivityFixture())
    );

    vi.spyOn(Deliveries, "get").mockResolvedValue(
      response({ ...createDeliveryFixture(), status: "completed" })
    );

    vi.spyOn(Accessorials, "list").mockResolvedValue(response(accessorials));
  });

  afterEach(() => vi.restoreAllMocks());

  it("approves the charge the broker chose and reloads the review", async () => {
    const approve = vi
      .spyOn(Accessorials, "approve")
      .mockResolvedValue(response(savedCharge({ status: "approved" })));

    const user = userEvent.setup();

    await renderDeliveryRoute({
      initialEntry: "/deliveries/delivery-1?tab=charges",
    });

    const card = await screen.findByRole("region", { name: "Charges" });

    await user.click(
      await within(card).findByRole("button", { name: "Approve" })
    );

    // Nothing is decided until the broker says yes.
    expect(approve).not.toHaveBeenCalled();

    await user.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", {
        name: "Approve",
      })
    );

    expect(approve).toHaveBeenCalledWith({
      path: { deliveryId: "delivery-1", accessorialId: "detention-1" },
      body: {},
      throwOnError: true,
    });

    await waitFor(() => expect(Accessorials.list).toHaveBeenCalledTimes(2));
  });

  it("settles a carrier's approved detention by marking it paid, never billed", async () => {
    const payable = {
      ...detention,
      id: "detention-payable-1",
      party: "payable" as const,
      status: "approved" as const,
      sourceAccessorialId: detention.id,
      carrierId: "carrier-1",
      carrierName: "Swift Haulers",
      ruleSource: "carrier" as const,
    };

    vi.mocked(Accessorials.list).mockResolvedValue(
      response({
        ...accessorials,
        carrier: {
          id: "carrier-1",
          name: "Swift Haulers",
          detentionFreeMinutes: null,
          detentionRateCents: null,
        },
        stops: [
          {
            stopId: "stop-2",
            position: 1,
            type: "dropoff",
            locationName: "Receiver DC",
            city: "Joliet",
            timeZone: "America/Chicago",
            appointmentStart: null,
            appointmentEnd: null,
            arrivedAt: "2026-09-24T14:00:00.000Z",
            departedAt: "2026-09-24T17:30:00.000Z",
            wait: { waitMinutes: 210, freeMinutes: 120, billableMinutes: 90 },
            arrivalSource: "driver",
            departureSource: "driver",
            coordinates: null,
            arrivalArea: null,
            presence: null,
          },
        ],
        accessorials: [{ ...detention, status: "approved" }, payable],
        totals: {
          receivable: [{ currency: "USD", amountCents: 9000 }],
          payable: [{ currency: "USD", amountCents: 9000 }],
        },
      })
    );

    const markPaid = vi
      .spyOn(Accessorials, "markPaid")
      .mockResolvedValue(response(savedCharge({ ...payable, status: "paid" })));

    const bill = vi.spyOn(Accessorials, "bill");
    const user = userEvent.setup();

    await renderDeliveryRoute({
      initialEntry: "/deliveries/delivery-1?tab=charges",
    });

    // The carrier's charge sits on its stop, beside the customer's.
    const owed = await screen.findByRole("region", {
      name: "Owed to Swift Haulers",
    });

    expect(
      within(owed).queryByRole("button", { name: "Mark billed" })
    ).not.toBeInTheDocument();

    await user.click(within(owed).getByRole("button", { name: "Mark paid" }));

    await user.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", {
        name: "Mark paid",
      })
    );

    expect(markPaid).toHaveBeenCalledWith({
      path: { deliveryId: "delivery-1", accessorialId: "detention-payable-1" },
      body: {},
      throwOnError: true,
    });

    expect(bill).not.toHaveBeenCalled();
  });

  it("adjusts detention by minutes only once a reason is given", async () => {
    const adjust = vi
      .spyOn(Accessorials, "adjust")
      .mockResolvedValue(
        response(savedCharge({ minutes: 60, amountCents: 6000 }))
      );

    const user = userEvent.setup();

    await renderDeliveryRoute({
      initialEntry: "/deliveries/delivery-1?tab=charges",
    });

    const card = await screen.findByRole("region", { name: "Charges" });

    await user.click(
      await within(card).findByRole("button", { name: "Adjust" })
    );

    const dialog = await screen.findByRole("dialog");
    const minutes = within(dialog).getByLabelText("Billable minutes");
    await user.clear(minutes);
    await user.type(minutes, "60");

    await user.click(
      within(dialog).getByRole("button", { name: "Save adjustment" })
    );

    expect(adjust).not.toHaveBeenCalled();

    await user.type(
      within(dialog).getByLabelText("Reason"),
      "Receiver log shows 3 h"
    );

    await user.click(
      within(dialog).getByRole("button", { name: "Save adjustment" })
    );

    await waitFor(() =>
      expect(adjust).toHaveBeenCalledWith({
        path: { deliveryId: "delivery-1", accessorialId: "detention-1" },
        body: { minutes: 60, note: "Receiver log shows 3 h" },
        throwOnError: true,
      })
    );
  });
});
