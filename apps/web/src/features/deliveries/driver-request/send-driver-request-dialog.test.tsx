import {
  ApiError,
  BrokerDriverRequests,
  CarrierDrivers,
  RosterDrivers,
} from "@roadvant/api-client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  carrierDriverFixture,
  carrierFixture,
} from "@/features/carriers/test-utils/carrier-fixture";
import { sdkResult } from "@/features/customers/test-utils/customer-fixture";
import type {
  RosterDriverCandidate,
  RosterDriverListItem,
} from "@/features/roster-drivers/roster-drivers.types";

import type { DeliveryDetail } from "../deliveries.types";
import { createDeliveryFixture } from "../shared/testing/delivery-fixture";
import { SendDriverRequestDialog } from "./send-driver-request-dialog";

const sentRequest = sdkResult({
  request: {
    email: "new@swift.test",
    emailStatus: "queued",
    id: "request-2",
    state: "pending" as const,
  },
});

function renderDialog() {
  const onOpenChange = vi.fn<(open: boolean) => void>();

  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  render(
    <QueryClientProvider client={client}>
      <SendDriverRequestDialog
        delivery={createDeliveryFixture({
          carrier: {
            id: carrierFixture.id,
            name: carrierFixture.name,
            mcNumber: carrierFixture.mcNumber,
            status: "active",
            archivedAt: null,
          },
          currentRequest: null,
        })}
        onOpenChange={onOpenChange}
        open
      />
    </QueryClientProvider>
  );

  return { dialog: within(screen.getByRole("dialog")), onOpenChange };
}

describe("sending a driver request for a load with a carrier", () => {
  beforeEach(() => {
    vi.spyOn(CarrierDrivers, "list").mockResolvedValue(
      sdkResult({ data: [carrierDriverFixture] })
    );

    vi.spyOn(toast, "error").mockReturnValue("");
    vi.spyOn(toast, "success").mockReturnValue("");
  });

  afterEach(() => vi.restoreAllMocks());

  it("saves a new email to the carrier's drivers only once the request was sent", async () => {
    const user = userEvent.setup();

    const send = vi
      .spyOn(BrokerDriverRequests, "sendDriverRequest")
      .mockRejectedValueOnce(new ApiError("Request failed", 500))
      .mockResolvedValue(sentRequest);

    const create = vi
      .spyOn(CarrierDrivers, "create")
      .mockResolvedValue(
        sdkResult({ ...carrierDriverFixture, email: "new@swift.test" })
      );

    const { dialog, onOpenChange } = renderDialog();
    await user.type(dialog.getByLabelText("Driver email"), "new@swift.test");

    await user.click(
      await dialog.findByRole("checkbox", {
        name: "Save to Swift Haulers's drivers",
      })
    );

    await user.type(dialog.getByLabelText("Driver name"), "Nia New");
    await user.click(dialog.getByRole("button", { name: "Send request" }));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Request failed")
    );

    expect(create).not.toHaveBeenCalled();

    await user.click(dialog.getByRole("button", { name: "Send request" }));

    await waitFor(() =>
      expect(create).toHaveBeenCalledWith({
        path: { carrierId: carrierFixture.id },
        body: { name: "Nia New", email: "new@swift.test" },
        throwOnError: true,
      })
    );

    expect(send).toHaveBeenCalledTimes(2);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("does not save an email the carrier already has, nor one left unchecked", async () => {
    const user = userEvent.setup();

    vi.spyOn(BrokerDriverRequests, "sendDriverRequest").mockResolvedValue(
      sentRequest
    );

    const create = vi.spyOn(CarrierDrivers, "create");
    const { dialog, onOpenChange } = renderDialog();
    const email = dialog.getByLabelText("Driver email");

    await user.type(email, "new@swift.test");

    await dialog.findByRole("checkbox", {
      name: "Save to Swift Haulers's drivers",
    });

    // A known address (any case) hides the offer.
    await user.clear(email);
    await user.type(email, "SAM@swift.test");

    expect(
      dialog.queryByRole("checkbox", {
        name: "Save to Swift Haulers's drivers",
      })
    ).not.toBeInTheDocument();

    await user.click(dialog.getByRole("button", { name: "Send request" }));

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(create).not.toHaveBeenCalled();
  });

  it("keeps the request sent and reports it when saving the driver fails", async () => {
    const user = userEvent.setup();

    vi.spyOn(BrokerDriverRequests, "sendDriverRequest").mockResolvedValue(
      sentRequest
    );

    vi.spyOn(CarrierDrivers, "create").mockRejectedValue(
      new ApiError("A driver with this email already exists", 409)
    );

    const { dialog, onOpenChange } = renderDialog();
    await user.type(dialog.getByLabelText("Driver email"), "new@swift.test");

    await user.click(
      await dialog.findByRole("checkbox", {
        name: "Save to Swift Haulers's drivers",
      })
    );

    await user.type(dialog.getByLabelText("Driver name"), "Nia New");
    await user.click(dialog.getByRole("button", { name: "Send request" }));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        "A driver with this email already exists"
      )
    );

    expect(toast.success).toHaveBeenCalledWith(
      "Request sent. The load is theirs once they accept."
    );

    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});

const MAYA_ID = "77777777-7777-4777-8777-777777777777";
const JAMAL_ID = "88888888-8888-4888-8888-888888888888";

function rosterDriver(
  id: string,
  name: string,
  availability: RosterDriverListItem["availability"]
): RosterDriverListItem {
  return {
    id,
    name,
    email: `${name.split(" ")[0]?.toLowerCase()}@fleet.test`,
    phone: null,
    truckNumber: null,
    trailerNumber: null,
    offDutyUntil: null,
    hasJoined: true,
    homeBase: null,
    completedLoads: 0,
    onTimePercent: null,
    archivedAt: null,
    availability,
    updatedAt: "2026-11-16T10:00:00.000Z",
  };
}

function candidate(
  id: string,
  name: string,
  ranking: Pick<RosterDriverCandidate, "feasibility" | "distanceMeters">
): RosterDriverCandidate {
  const located = ranking.distanceMeters !== null;

  return {
    id,
    name,
    truckNumber: null,
    trailerNumber: null,
    offDutyUntil: null,
    hasJoined: true,
    availability: { status: "free", delivery: null, lastLocationAt: null },
    origin: located
      ? {
          kind: "last_drop",
          city: "Columbus",
          region: "OH",
          at: "2026-11-16T10:00:00.000Z",
          coordinates: { latitude: 39.9, longitude: -83.1 },
        }
      : {
          kind: "unknown",
          city: null,
          region: null,
          at: null,
          coordinates: null,
        },
    livePosition: null,
    driveSeconds: located ? 1200 : null,
    driveSource: located ? "estimated" : null,
    availableAt: "2026-11-17T18:00:00.000Z",
    ...ranking,
  };
}

function renderOwnDriverDialog(
  rosterDriverOnLoad: DeliveryDetail["rosterDriver"]
) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  render(
    <QueryClientProvider client={client}>
      <SendDriverRequestDialog
        delivery={createDeliveryFixture({
          carrier: null,
          rosterDriver: rosterDriverOnLoad,
          currentRequest: null,
        })}
        onOpenChange={vi.fn<(open: boolean) => void>()}
        open
      />
    </QueryClientProvider>
  );

  return within(screen.getByRole("dialog"));
}

describe("giving a load the organization runs itself to a driver", () => {
  beforeEach(() => {
    vi.spyOn(RosterDrivers, "list").mockResolvedValue(
      sdkResult({
        data: [
          rosterDriver(MAYA_ID, "Maya Patel", {
            status: "free",
            delivery: null,
            lastLocationAt: null,
          }),
          rosterDriver(JAMAL_ID, "Jamal Reed", {
            status: "on_load",
            delivery: { id: "delivery-9", loadNumber: "CRF-9" },
            lastLocationAt: null,
          }),
        ],
        meta: { page: 1, pageSize: 100, total: 2, pageCount: 1 },
      })
    );

    vi.spyOn(BrokerDriverRequests, "sendDriverRequest").mockResolvedValue(
      sentRequest
    );

    // Ranking is unavailable unless a test says otherwise.
    vi.spyOn(RosterDrivers, "listCandidates").mockRejectedValue(
      new ApiError("Ranking failed", 503)
    );

    vi.spyOn(toast, "error").mockReturnValue("");
    vi.spyOn(toast, "success").mockReturnValue("");
  });

  afterEach(() => vi.restoreAllMocks());

  it("assigns a ranked driver outright, never hiding the ones who may miss the pickup", async () => {
    const user = userEvent.setup();

    vi.spyOn(RosterDrivers, "listCandidates").mockResolvedValue(
      sdkResult({
        pickup: {
          latitude: 39.96,
          longitude: -83,
          windowStart: null,
          windowEnd: "2026-11-17T22:00:00.000Z",
        },
        data: [
          candidate(JAMAL_ID, "Jamal Reed", {
            feasibility: "makes_it",
            distanceMeters: 16_093,
          }),
          candidate(MAYA_ID, "Maya Patel", {
            feasibility: "unknown",
            distanceMeters: null,
          }),
        ],
      })
    );

    const dialog = renderOwnDriverDialog(null);

    const ranked = await dialog.findByRole("radiogroup", {
      name: "Our drivers, free ones first",
    });

    expect(
      within(ranked)
        .getAllByRole("radio")
        .map((radio) => radio.closest("label")?.textContent)
    ).toStrictEqual([
      expect.stringMatching(/Jamal Reed.*10 mi from the pickup/u),
      expect.stringMatching(/Maya Patel.*location unknown/u),
    ]);

    // Nobody picked yet: there is nothing to assign.
    expect(
      dialog.getByRole("button", { name: "Assign driver" })
    ).toBeDisabled();

    await user.click(
      within(ranked).getByRole("radio", { name: /Maya Patel/u })
    );

    expect(dialog.queryByLabelText("Driver email")).not.toBeInTheDocument();

    await user.click(dialog.getByRole("button", { name: "Assign driver" }));

    await waitFor(() =>
      expect(BrokerDriverRequests.sendDriverRequest).toHaveBeenCalledWith({
        path: { id: expect.any(String) },
        body: { rosterDriverId: MAYA_ID, expiresAt: null },
        throwOnError: true,
      })
    );
  });

  it("lists drivers by name when ranking fails, so assignment still works", async () => {
    const user = userEvent.setup();
    const dialog = renderOwnDriverDialog(null);

    await expect(
      dialog.findByText(
        "Drivers couldn't be ranked right now, so they are listed by name."
      )
    ).resolves.toBeInTheDocument();

    await user.click(await dialog.findByRole("combobox", { name: "Driver" }));

    // Who is busy shows before choosing.
    await expect(
      screen.findByRole("option", { name: "Jamal Reed · On a load (CRF-9)" })
    ).resolves.toBeInTheDocument();

    await user.click(screen.getByRole("option", { name: "Maya Patel · Free" }));

    expect(dialog.queryByLabelText("Driver email")).not.toBeInTheDocument();

    await user.click(dialog.getByRole("button", { name: "Assign driver" }));

    await waitFor(() =>
      expect(BrokerDriverRequests.sendDriverRequest).toHaveBeenCalledWith({
        path: { id: expect.any(String) },
        body: { rosterDriverId: MAYA_ID, expiresAt: null },
        throwOnError: true,
      })
    );
  });

  it("invites someone outside the roster by email, with an offer that expires the same shift", async () => {
    const user = userEvent.setup();
    const dialog = renderOwnDriverDialog(null);

    await user.click(
      await dialog.findByRole("button", { name: "Invite someone by email" })
    );

    await user.type(dialog.getByLabelText("Driver email"), "temp@hire.test");
    await user.click(dialog.getByRole("button", { name: "Send request" }));

    await waitFor(() =>
      expect(BrokerDriverRequests.sendDriverRequest).toHaveBeenCalledOnce()
    );

    const [sent] =
      vi.mocked(BrokerDriverRequests.sendDriverRequest).mock.calls[0] ?? [];

    expect(sent?.body).toStrictEqual({
      email: "temp@hire.test",
      expiresAt: expect.any(String),
    });

    const opensForMs = Date.parse(sent?.body.expiresAt ?? "") - Date.now();

    expect(opensForMs).toBeGreaterThan(119 * 60_000);
    expect(opensForMs).toBeLessThanOrEqual(120 * 60_000);
  });

  it("reassigns a load an own driver runs only to another own driver", async () => {
    const user = userEvent.setup();

    const dialog = renderOwnDriverDialog({
      id: JAMAL_ID,
      name: "Jamal Reed",
      archivedAt: null,
    });

    await user.click(await dialog.findByRole("combobox", { name: "Driver" }));
    await user.click(screen.getByRole("option", { name: "Maya Patel · Free" }));

    expect(
      dialog.queryByRole("button", { name: "Invite someone by email" })
    ).not.toBeInTheDocument();

    await user.click(dialog.getByRole("button", { name: "Assign driver" }));

    await waitFor(() =>
      expect(BrokerDriverRequests.sendDriverRequest).toHaveBeenCalledWith(
        expect.objectContaining({
          body: { rosterDriverId: MAYA_ID, expiresAt: null },
        })
      )
    );
  });
});
