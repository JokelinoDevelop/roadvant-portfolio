import {
  ApiError,
  BrokerDriverRequests,
  CarrierDrivers,
  RosterDrivers,
} from "@roadvant/api-client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { sdkResult } from "@/features/customers/test-utils/customer-fixture";

import type { DeliveryListItem } from "../deliveries.types";
import { DispatchDriverPopover } from "./dispatch-driver-popover";

const MAYA_ID = "77777777-7777-4777-8777-777777777777";
const DELIVERY_ID = "11111111-1111-4111-8111-000000000001";

function renderCell(driver: Partial<DeliveryListItem> = {}) {
  // SAFETY: The popover reads only the load's number, driver and allowed actions.
  const row = {
    allowedActions: ["send_request"],
    carrier: null,
    currentRequest: null,
    id: DELIVERY_ID,
    loadNumber: "CRF-7",
    rosterDriver: null,
    status: "awaiting_driver",
    trailerNumber: null,
    truckNumber: null,
    ...driver,
  } as DeliveryListItem;

  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  render(
    <QueryClientProvider client={client}>
      <DispatchDriverPopover organizationId="org-1" row={row}>
        No driver yet
      </DispatchDriverPopover>
    </QueryClientProvider>
  );
}

async function pickMaya(user: ReturnType<typeof userEvent.setup>) {
  await user.click(
    screen.getByRole("button", { name: "Assign a driver to CRF-7" })
  );

  await user.click(await screen.findByRole("combobox", { name: "Driver" }));
  await user.click(await screen.findByRole("option", { name: /Maya Patel/u }));
}

describe("giving a load a driver from its row", () => {
  beforeEach(() => {
    vi.spyOn(RosterDrivers, "list").mockResolvedValue(
      sdkResult({
        data: [
          {
            id: MAYA_ID,
            name: "Maya Patel",
            email: "maya@fleet.test",
            phone: null,
            truckNumber: null,
            trailerNumber: null,
            offDutyUntil: null,
            hasJoined: true,
            homeBase: null,
            completedLoads: 0,
            onTimePercent: null,
            archivedAt: null,
            availability: {
              status: "free" as const,
              delivery: null,
              lastLocationAt: null,
            },
            updatedAt: "2026-11-16T10:00:00.000Z",
          },
        ],
        meta: { page: 1, pageSize: 100, total: 1, pageCount: 1 },
      })
    );

    // Ranking is unavailable, so drivers are listed by name.
    vi.spyOn(RosterDrivers, "listCandidates").mockRejectedValue(
      new ApiError("Ranking failed", 503)
    );

    vi.spyOn(toast, "error").mockReturnValue("");
    vi.spyOn(toast, "success").mockReturnValue("");
  });

  afterEach(() => vi.restoreAllMocks());

  it("assigns the picked driver only once the dispatcher confirms", async () => {
    const send = vi
      .spyOn(BrokerDriverRequests, "sendDriverRequest")
      .mockResolvedValue(
        sdkResult({
          request: {
            email: "maya@fleet.test",
            emailStatus: "queued",
            id: "request-1",
            state: "pending" as const,
          },
        })
      );

    const user = userEvent.setup();
    renderCell();
    await pickMaya(user);

    // Picking alone changes nothing.
    expect(send).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Assign driver" }));

    await waitFor(() =>
      expect(send).toHaveBeenCalledExactlyOnceWith({
        path: { id: DELIVERY_ID },
        body: { rosterDriverId: MAYA_ID, expiresAt: null },
        throwOnError: true,
      })
    );
  });

  it("takes the driver off the load only once the dispatcher confirms", async () => {
    const revoke = vi
      .spyOn(BrokerDriverRequests, "revokeDriverRequest")
      .mockResolvedValue(sdkResult({ request: null }));

    const user = userEvent.setup();

    renderCell({
      allowedActions: ["send_request", "revoke_request"],
      currentRequest: {
        driverName: null,
        driverPhone: null,
        email: "maya@fleet.test",
        expired: false,
        id: "request-1",
        rosterDriverName: "Maya Patel",
        state: "accepted",
      },
    });

    await user.click(
      screen.getByRole("button", { name: "Maya Patel, driver of CRF-7" })
    );

    await user.click(
      await screen.findByRole("button", { name: "Take off this load" })
    );

    // Asked first: nothing has changed yet.
    expect(revoke).not.toHaveBeenCalled();

    await user.click(
      screen.getByRole("button", { name: "Take off this load" })
    );

    await waitFor(() =>
      expect(revoke).toHaveBeenCalledExactlyOnceWith({
        path: { id: DELIVERY_ID, requestId: "request-1" },
        throwOnError: true,
      })
    );
  });

  it("leaves the load alone when the dispatcher cancels", async () => {
    const send = vi.spyOn(BrokerDriverRequests, "sendDriverRequest");
    const user = userEvent.setup();
    renderCell();
    await pickMaya(user);

    await user.click(screen.getByRole("button", { name: "Cancel" }));

    expect(send).not.toHaveBeenCalled();

    // Back to the first step, where asking by email is offered in place.
    await user.click(
      screen.getByRole("button", { name: "Invite someone by email instead" })
    );

    expect(screen.getByRole("textbox", { name: "Driver email" })).toBeVisible();
  });

  it("asks a carrier's driver by email from the same card", async () => {
    vi.spyOn(CarrierDrivers, "list").mockResolvedValue(sdkResult({ data: [] }));

    const send = vi
      .spyOn(BrokerDriverRequests, "sendDriverRequest")
      .mockResolvedValue(
        sdkResult({
          request: {
            email: "sam@lonestar.test",
            emailStatus: "queued",
            id: "request-2",
            state: "pending" as const,
          },
        })
      );

    const user = userEvent.setup();

    // SAFETY: The card reads only the carrier's id and name.
    renderCell({
      carrier: { id: "carrier-1", name: "Lone Star" },
    } as Partial<DeliveryListItem>);

    await user.click(
      screen.getByRole("button", { name: "Assign a driver to CRF-7" })
    );

    const sendButton = screen.getByRole("button", { name: "Send request" });

    // Nothing to send until there is someone to ask.
    expect(sendButton).toBeDisabled();

    await user.type(
      await screen.findByRole("textbox", { name: "Driver email" }),
      "sam@lonestar.test"
    );

    await user.click(sendButton);

    await waitFor(() =>
      expect(send).toHaveBeenCalledExactlyOnceWith({
        path: { id: DELIVERY_ID },
        body: {
          email: "sam@lonestar.test",
          expiresAt: expect.any(String),
        },
        throwOnError: true,
      })
    );
  });
});
