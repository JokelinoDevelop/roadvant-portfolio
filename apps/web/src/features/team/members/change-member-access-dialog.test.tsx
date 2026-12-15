import { MemberAccess } from "@roadvant/api-client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { teamKeys } from "../team.queries";
import type { TeamMember } from "../team.types";
import { ChangeMemberAccessDialog } from "./change-member-access-dialog";

const member: TeamMember = {
  id: "member",
  organizationId: "org",
  role: "broker",
  userId: "user-1",
  createdAt: "2026-10-29T00:00:00Z",
  user: {
    id: "user-1",
    name: "Ada Broker",
    email: "ada@test.com",
    image: null,
  },
  teams: [],
  customerAccess: "teams",
};

function sdkResult<T>(data: T) {
  return {
    data,
    request: new Request("http://localhost"),
    response: new Response(),
  };
}

describe("change-member-access-dialog", () => {
  beforeEach(() => {
    vi.spyOn(toast, "success").mockReturnValue("");
    vi.spyOn(toast, "error").mockReturnValue("");
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("saves the chosen access and refreshes the members list", async () => {
    const save = vi
      .spyOn(MemberAccess, "setCustomerAccess")
      .mockResolvedValue(sdkResult({ userId: "user-1", access: "all" }));

    const client = new QueryClient();

    client.setQueryData(teamKeys.listMembers({ organizationId: "org" }), {
      data: [],
    });

    const onOpenChange = vi.fn<(open: boolean) => void>();

    render(
      <QueryClientProvider client={client}>
        <ChangeMemberAccessDialog
          member={member}
          onOpenChange={onOpenChange}
          open
        />
      </QueryClientProvider>
    );

    const user = userEvent.setup();
    await user.click(screen.getByRole("radio", { name: /All customers/u }));
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({
        path: { userId: "user-1" },
        body: { access: "all" },
      })
    );

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));

    expect(
      client.getQueryState(teamKeys.listMembers({ organizationId: "org" }))
        ?.isInvalidated
    ).toBeTruthy();
  });

  it("keeps the editor open and reports a refused change", async () => {
    vi.spyOn(MemberAccess, "setCustomerAccess").mockRejectedValue(
      new Error("Owners and managers always see every customer")
    );

    const onOpenChange = vi.fn<(open: boolean) => void>();

    render(
      <QueryClientProvider client={new QueryClient()}>
        <ChangeMemberAccessDialog
          member={member}
          onOpenChange={onOpenChange}
          open
        />
      </QueryClientProvider>
    );

    const user = userEvent.setup();
    await user.click(screen.getByRole("radio", { name: /All customers/u }));
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        "Owners and managers always see every customer"
      )
    );

    expect(onOpenChange).not.toHaveBeenCalled();
  });
});
