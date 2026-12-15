import { OrganizationMembers, Teams } from "@roadvant/api-client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CreateTeamDialog } from "./create-team/create-team-dialog";
import { DeleteTeamDialog } from "./delete-team/delete-team-dialog";
import { teamsKeys } from "./teams.queries";

const TEAM = {
  id: "00000000-0000-4000-8000-000000000001",
  name: "North",
  memberCount: 2,
  customerCount: 3,
};

function sdkResult<T>(data: T) {
  return {
    data,
    request: new Request("http://localhost"),
    response: new Response(),
  };
}

describe("team workflows", () => {
  beforeEach(() => {
    vi.spyOn(toast, "success").mockReturnValue("");
    vi.spyOn(toast, "error").mockReturnValue("");

    vi.spyOn(OrganizationMembers, "list").mockResolvedValue(
      sdkResult({
        data: [],
        meta: { page: 1, pageCount: 0, pageSize: 100, total: 0 },
      })
    );
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("creates a team and refreshes the team list", async () => {
    const create = vi.spyOn(Teams, "create").mockResolvedValue(
      sdkResult({
        id: TEAM.id,
        name: "North",
        createdAt: "2026-11-23T10:00:00.000Z",
        updatedAt: "2026-11-23T10:00:00.000Z",
      })
    );

    const client = new QueryClient();
    client.setQueryData(teamsKeys.list("org"), []);

    render(
      <QueryClientProvider client={client}>
        <CreateTeamDialog organizationId="org" />
      </QueryClientProvider>
    );

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "New team" }));
    await user.type(screen.getByLabelText("Team name"), "  North ");
    await user.click(screen.getByRole("button", { name: "Create team" }));

    await waitFor(() =>
      expect(create).toHaveBeenCalledWith(
        expect.objectContaining({ body: { name: "North" } })
      )
    );

    await waitFor(() =>
      expect(
        client.getQueryState(teamsKeys.list("org"))?.isInvalidated
      ).toBeTruthy()
    );
  });

  it("keeps a team whose delete failed and reports why", async () => {
    vi.spyOn(Teams, "delete").mockRejectedValue(new Error("Team not found"));

    const client = new QueryClient();
    client.setQueryData(teamsKeys.list("org"), [TEAM]);

    const onDeleted = vi.fn<() => void>();
    const onOpenChange = vi.fn<(open: boolean) => void>();

    render(
      <QueryClientProvider client={client}>
        <DeleteTeamDialog
          onDeleted={onDeleted}
          onOpenChange={onOpenChange}
          open
          organizationId="org"
          team={TEAM}
        />
      </QueryClientProvider>
    );

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Delete team" }));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("Team not found")
    );

    expect(onDeleted).not.toHaveBeenCalled();
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
    expect(client.getQueryData(teamsKeys.list("org"))).toStrictEqual([TEAM]);
  });
});
