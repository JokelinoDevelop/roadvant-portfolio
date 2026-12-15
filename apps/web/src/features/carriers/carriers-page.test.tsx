import { Carriers } from "@roadvant/api-client";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { sdkResult } from "../customers/test-utils/customer-fixture";
import { carrierFixture } from "./test-utils/carrier-fixture";
import { renderCarrierRoute } from "./test-utils/render-carrier-route";

describe("carrier directory workflows", () => {
  beforeEach(() => {
    vi.spyOn(window, "scrollTo").mockImplementation(() => {});

    vi.spyOn(Carriers, "list").mockResolvedValue(
      sdkResult({
        data: [
          {
            ...carrierFixture,
            driverCount: 2,
            loadCount: 0,
            completedLoads: 0,
            onTimePercent: null,
            lastLoadAt: null,
          },
        ],
        meta: { page: 1, pageSize: 10, total: 1, pageCount: 1 },
      })
    );

    vi.spyOn(Carriers, "create").mockResolvedValue(sdkResult(carrierFixture));
    vi.spyOn(toast, "error").mockReturnValue("");
    vi.spyOn(toast, "success").mockReturnValue("");
  });

  afterEach(() => vi.restoreAllMocks());

  it("asks the API for the archived view as a flag and for both statuses by default", async () => {
    const user = userEvent.setup();
    await renderCarrierRoute("/carriers?page=3");

    await waitFor(() =>
      expect(Carriers.list).toHaveBeenCalledWith(
        expect.objectContaining({
          query: {
            page: 3,
            pageSize: 10,
            archived: "false",
            sort: "asc",
            sortBy: "name",
          },
        })
      )
    );

    await user.click(screen.getByRole("tab", { name: /^Archived/u }));

    await waitFor(() =>
      expect(Carriers.list).toHaveBeenLastCalledWith(
        expect.objectContaining({
          query: {
            page: 1,
            pageSize: 10,
            archived: "true",
            sort: "asc",
            sortBy: "name",
          },
        })
      )
    );
  });

  it("adds a carrier, refusing an MC number without digits, and opens its page", async () => {
    const user = userEvent.setup();
    const { router } = await renderCarrierRoute();

    await user.click(
      await screen.findByRole("button", { name: "Add carrier" })
    );

    const dialog = within(screen.getByRole("dialog"));
    await user.type(dialog.getByLabelText("Carrier name"), "Swift Haulers");
    await user.type(dialog.getByLabelText("MC number"), "MC-ABC");
    await user.click(dialog.getByRole("button", { name: "Add carrier" }));

    expect(Carriers.create).not.toHaveBeenCalled();

    await user.clear(dialog.getByLabelText("MC number"));
    await user.type(dialog.getByLabelText("MC number"), "MC-012345");
    await user.click(dialog.getByRole("button", { name: "Add carrier" }));

    await waitFor(() =>
      expect(Carriers.create).toHaveBeenCalledWith({
        body: {
          name: "Swift Haulers",
          mcNumber: "MC-012345",
          dotNumber: "",
          contactName: "",
          contactEmail: "",
          contactPhone: "",
          dispatchEmail: "",
          notes: "",
          detentionFreeMinutes: null,
          detentionRateCents: null,
        },
        throwOnError: true,
      })
    );

    await waitFor(() =>
      expect(router.state.location.pathname).toBe(
        `/carriers/${carrierFixture.id}`
      )
    );
  });
});
