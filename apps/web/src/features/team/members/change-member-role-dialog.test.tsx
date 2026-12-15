import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { seedActiveOrganization } from "@/features/organizations/test-utils/active-organization";
import type { authClient } from "@/lib/better-auth/auth-client";

import { teamKeys } from "../team.queries";
import { ChangeMemberRoleDialog } from "./change-member-role-dialog";

const { update } = vi.hoisted(() => ({
  update: vi.fn<typeof authClient.organization.updateMemberRole>(),
}));

vi.mock(import("@/lib/better-auth/auth-client"), async (importOriginal) => {
  const actual = await importOriginal();

  return {
    ...actual,
    authClient: {
      ...actual.authClient,
      organization: {
        ...actual.authClient.organization,
        updateMemberRole: update,
      },
    },
  };
});

describe("change-member-role-dialog", () => {
  beforeEach(() => {
    vi.spyOn(toast, "success").mockReturnValue("");
    vi.spyOn(toast, "error").mockReturnValue("");
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  const member = {
    id: "member",
    organizationId: "org",
    role: "dispatcher" as const,
    userId: "user",
    createdAt: "2026-10-29T00:00:00Z",
    user: { id: "user", name: "Ada", email: "ada@test.com", image: null },
    teams: [],
    customerAccess: "all" as const,
  };

  it("persists the role, waits for confirmation, and retains the editor after rejection", async () => {
    const response =
      Promise.withResolvers<
        Awaited<ReturnType<typeof authClient.organization.updateMemberRole>>
      >();

    update.mockReturnValueOnce(response.promise).mockResolvedValueOnce({
      data: { ...member, role: "manager", createdAt: new Date() },
      error: null,
    });

    const client = new QueryClient();

    seedActiveOrganization(client, { id: "org", role: "owner" });

    client.setQueryData(teamKeys.listMembers({ organizationId: "org" }), {
      data: [member],
    });

    const onOpenChange = vi.fn<() => void>();

    render(
      <QueryClientProvider client={client}>
        <ChangeMemberRoleDialog
          member={member}
          open
          onOpenChange={onOpenChange}
        />
      </QueryClientProvider>
    );

    const user = userEvent.setup();
    await user.click(screen.getByRole("radio", { name: /Manager/u }));
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    expect(update).toHaveBeenCalledWith({
      memberId: "member",
      organizationId: "org",
      role: "manager",
    });

    expect(toast.success).not.toHaveBeenCalled();

    act(() => {
      response.resolve({
        data: null,
        error: { message: "Forbidden", status: 403, statusText: "Forbidden" },
      });
    });

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Forbidden"));
    expect(onOpenChange).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(toast.success).toHaveBeenCalledOnce();

    expect(
      client.getQueryState(teamKeys.listMembers({ organizationId: "org" }))
        ?.isInvalidated
    ).toBeTruthy();

    client.clear();
  });
});
