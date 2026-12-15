import { Customers, Teams } from "@roadvant/api-client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { teamsKeys } from "@/features/team/teams/teams.queries";

import { customersKeys } from "../customers.queries";
import { customerFixture, sdkResult } from "../test-utils/customer-fixture";
import { EditCustomerTeamsDialog } from "./edit-customer-teams-dialog";

const NORTH = { id: "00000000-0000-4000-8000-000000000001", name: "North" };
const SOUTH = { id: "00000000-0000-4000-8000-000000000002", name: "South" };

describe("edit-customer-teams-dialog", () => {
  beforeEach(() => {
    vi.spyOn(toast, "success").mockReturnValue("");
    vi.spyOn(toast, "error").mockReturnValue("");
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("sends the chosen teams and refreshes the customer", async () => {
    const save = vi
      .spyOn(Customers, "setTeams")
      .mockResolvedValue(sdkResult({ teams: [NORTH, SOUTH] }));

    vi.spyOn(Teams, "list").mockResolvedValue(
      sdkResult({
        data: [
          { ...NORTH, memberCount: 1, customerCount: 3 },
          { ...SOUTH, memberCount: 0, customerCount: 1 },
        ],
      })
    );

    const client = new QueryClient();

    client.setQueryData(teamsKeys.list("org"), [
      { ...NORTH, memberCount: 1, customerCount: 2 },
      { ...SOUTH, memberCount: 0, customerCount: 0 },
    ]);

    client.setQueryData(
      customersKeys.detail("org", customerFixture.id),
      customerFixture
    );

    const onOpenChange = vi.fn<(open: boolean) => void>();

    render(
      <QueryClientProvider client={client}>
        <EditCustomerTeamsDialog
          customer={{ ...customerFixture, teams: [NORTH] }}
          onOpenChange={onOpenChange}
          open
          organizationId="org"
        />
      </QueryClientProvider>
    );

    const user = userEvent.setup();
    await user.click(screen.getByRole("checkbox", { name: "South" }));
    await user.click(screen.getByRole("button", { name: "Save" }));

    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({
        path: { id: customerFixture.id },
        body: { teamIds: [NORTH.id, SOUTH.id] },
      })
    );

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));

    expect(
      client.getQueryState(customersKeys.detail("org", customerFixture.id))
        ?.isInvalidated
    ).toBeTruthy();
  });
});
