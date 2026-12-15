import { Customers } from "@roadvant/api-client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { seedActiveOrganization } from "@/features/organizations/test-utils/active-organization";
import { teamsKeys } from "@/features/team/teams/teams.queries";

import { customerFixture, sdkResult } from "../test-utils/customer-fixture";
import { CreateCustomerDialog } from "./create-customer-dialog";

const NORTH = { id: "00000000-0000-4000-8000-000000000001", name: "North" };
const SOUTH = { id: "00000000-0000-4000-8000-000000000002", name: "South" };

describe("creating a customer as a member on several teams", () => {
  beforeEach(() => {
    vi.spyOn(toast, "success").mockReturnValue("");
    vi.spyOn(toast, "error").mockReturnValue("");
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("asks which team the customer joins and sends the choice", async () => {
    const create = vi
      .spyOn(Customers, "create")
      .mockResolvedValue(sdkResult({ ...customerFixture, teams: [SOUTH] }));

    const client = new QueryClient();
    seedActiveOrganization(client, { id: "org", role: "broker" });

    client.setQueryData(teamsKeys.access("org"), {
      access: "teams",
      restricted: true,
      teams: [NORTH, SOUTH],
    });

    const onCreated = vi.fn<() => void>();

    render(
      <QueryClientProvider client={client}>
        <CreateCustomerDialog onCreated={onCreated} organizationId="org" />
      </QueryClientProvider>
    );

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Add customer" }));
    await user.type(screen.getByLabelText("Company name"), "Acme Logistics");
    await user.click(screen.getByRole("button", { name: "Add customer" }));

    await expect(
      screen.findByText("Choose a team for this customer.")
    ).resolves.toBeInTheDocument();

    expect(create).not.toHaveBeenCalled();

    await user.click(screen.getByRole("checkbox", { name: "South" }));
    await user.click(screen.getByRole("button", { name: "Add customer" }));

    await waitFor(() =>
      expect(create).toHaveBeenCalledWith(
        expect.objectContaining({
          body: expect.objectContaining({
            name: "Acme Logistics",
            teamIds: [SOUTH.id],
          }),
        })
      )
    );

    await waitFor(() => expect(onCreated).toHaveBeenCalledOnce());
  });
});
