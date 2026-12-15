import { RosterDrivers } from "@roadvant/api-client";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { sdkResult } from "../customers/test-utils/customer-fixture";
import type { RosterDriver } from "./roster-drivers.types";
import { renderRosterDriversRoute } from "./test-utils/render-roster-drivers-route";

const createdDriver: RosterDriver = {
  id: "77777777-7777-4777-8777-777777777777",
  organizationId: "organization-1",
  name: "Maya Patel",
  email: "maya@fleet.test",
  phone: null,
  truckNumber: "T-112",
  trailerNumber: null,
  offDutyUntil: null,
  hasJoined: true,
  notes: null,
  homeBase: null,
  archivedAt: null,
  availability: { status: "free", delivery: null, lastLocationAt: null },
  createdBy: "user-1",
  createdAt: "2026-11-16T10:00:00.000Z",
  updatedAt: "2026-11-16T10:00:00.000Z",
};

describe("driver roster workflows", () => {
  beforeEach(() => {
    vi.spyOn(window, "scrollTo").mockImplementation(() => {});

    vi.spyOn(RosterDrivers, "list").mockResolvedValue(
      sdkResult({
        data: [],
        meta: { page: 1, pageSize: 10, total: 0, pageCount: 0 },
      })
    );

    vi.spyOn(RosterDrivers, "create").mockResolvedValue(
      sdkResult(createdDriver)
    );

    vi.spyOn(toast, "error").mockReturnValue("");
    vi.spyOn(toast, "success").mockReturnValue("");
  });

  afterEach(() => vi.restoreAllMocks());

  it("asks the API for one availability only when filtered", async () => {
    await renderRosterDriversRoute("/drivers?availability=on_load");

    await waitFor(() =>
      expect(RosterDrivers.list).toHaveBeenCalledWith(
        expect.objectContaining({
          query: {
            page: 1,
            pageSize: 10,
            archived: "false",
            availability: "on_load",
            sort: "asc",
            sortBy: "name",
          },
        })
      )
    );
  });

  it("lists every current driver beside the map and leads from a driver to their load", async () => {
    const onLoad = {
      status: "on_load" as const,
      delivery: {
        id: "88888888-8888-4888-8888-888888888888",
        loadNumber: "CRF-1",
      },
      lastLocationAt: "2026-11-16T09:00:00.000Z",
    };

    vi.mocked(RosterDrivers.list).mockResolvedValue(
      sdkResult({
        data: [
          {
            ...createdDriver,
            availability: onLoad,
            completedLoads: 3,
            onTimePercent: 100,
          },
        ],
        meta: { page: 1, pageSize: 100, total: 1, pageCount: 1 },
      })
    );

    vi.spyOn(RosterDrivers, "listPositions").mockResolvedValue(
      sdkResult({
        data: [
          {
            id: createdDriver.id,
            name: createdDriver.name,
            truckNumber: createdDriver.truckNumber,
            availability: onLoad,
            position: null,
            headingTo: { city: "Joliet", region: "Illinois" },
          },
        ],
      })
    );

    const user = userEvent.setup();
    // The archive has no map: the layout wins over a stale `archived`.
    await renderRosterDriversRoute("/drivers?layout=map&archived=true");

    await user.click(
      await screen.findByRole("button", {
        name: /Maya Patel.*Heading to Joliet, Illinois/u,
      })
    );

    expect(
      screen.getByRole("link", { name: "Open load CRF-1" })
    ).toHaveAttribute("href", `/deliveries/${onLoad.delivery.id}`);

    expect(RosterDrivers.list).toHaveBeenCalledWith(
      expect.objectContaining({
        query: expect.objectContaining({
          archived: "false",
          page: 1,
          pageSize: 100,
        }),
      })
    );
  });

  it("adds a driver with their equipment and refuses one without a valid email", async () => {
    const user = userEvent.setup();
    const { router } = await renderRosterDriversRoute();

    await user.click(await screen.findByRole("button", { name: "Add driver" }));

    const dialog = within(screen.getByRole("dialog"));
    await user.type(dialog.getByLabelText("Driver name"), "Maya Patel");
    await user.type(dialog.getByLabelText("Email"), "maya@");
    await user.type(dialog.getByLabelText("Truck number"), "T-112");
    await user.click(dialog.getByRole("button", { name: "Add driver" }));

    expect(RosterDrivers.create).not.toHaveBeenCalled();

    await user.type(dialog.getByLabelText("Email"), "fleet.test");
    await user.click(dialog.getByRole("button", { name: "Add driver" }));

    await waitFor(() =>
      expect(RosterDrivers.create).toHaveBeenCalledWith({
        body: {
          name: "Maya Patel",
          email: "maya@fleet.test",
          phone: "",
          truckNumber: "T-112",
          trailerNumber: "",
          notes: "",
          homeBase: null,
        },
        throwOnError: true,
      })
    );

    // Their page, where home base and notes are added.
    await waitFor(() =>
      expect(router.state.location.pathname).toBe(
        `/drivers/${createdDriver.id}`
      )
    );
  });
});
