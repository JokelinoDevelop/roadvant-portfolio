import { ApiError, OrganizationInvitations } from "@roadvant/api-client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { InviteMemberDialog } from "./invite-member-dialog";

describe(InviteMemberDialog, () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(OrganizationInvitations, "create");
    vi.spyOn(toast, "error").mockReturnValue("");
    vi.spyOn(toast, "success").mockReturnValue("");
  });

  it("submits the normalized email and resets after a successful invitation", async () => {
    const user = userEvent.setup();

    vi.mocked(OrganizationInvitations.create).mockResolvedValue({
      data: {
        id: "22222222-2222-4222-8222-222222222222",
        organizationId: "11111111-1111-4111-8111-111111111111",
        email: "alex@northstar.dev",
        role: "dispatcher",
        status: "pending",
        expiresAt: "2026-09-22T12:00:00.000Z",
        createdAt: "2026-09-20T12:00:00.000Z",
        inviterId: "33333333-3333-4333-8333-333333333333",
        customerAccess: "all",
        teams: [],
      },
      request: new Request("http://localhost"),
      response: new Response(),
    });

    renderDialog();

    await user.click(screen.getByRole("button", { name: "Invite member" }));

    await user.type(screen.getByLabelText("Email"), "alex@northstar.dev");

    await chooseRole(user, /Dispatcher/u);
    await user.click(screen.getByRole("button", { name: "Send invitation" }));

    await waitFor(() => {
      expect(OrganizationInvitations.create).toHaveBeenCalledWith({
        headers: { "Idempotency-Key": expect.any(String) },
        body: {
          email: "alex@northstar.dev",
          role: "dispatcher",
          customerAccess: "all",
          teamIds: [],
        },
        throwOnError: true,
      });
    });

    expect(toast.success).toHaveBeenCalledWith(
      "Invitation sent to alex@northstar.dev."
    );

    expect(
      screen.queryByRole("heading", { name: "Invite a member" })
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Invite member" }));

    expect(screen.getByLabelText("Email")).toHaveValue("");
  });

  it("keeps the dialog and entered email open when invitation fails", async () => {
    const user = userEvent.setup();

    vi.mocked(OrganizationInvitations.create).mockRejectedValue(
      new ApiError("This address already has a pending invitation.", 409)
    );

    renderDialog();

    await user.click(screen.getByRole("button", { name: "Invite member" }));
    const emailInput = screen.getByLabelText("Email");
    await user.type(emailInput, "alex@northstar.dev");
    await chooseRole(user, /Broker/u);
    await user.click(screen.getByRole("button", { name: "Send invitation" }));

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith(
        "This address already has a pending invitation."
      );
    });

    expect(
      screen.getByRole("heading", { name: "Invite a member" })
    ).toBeInTheDocument();

    expect(emailInput).toHaveValue("alex@northstar.dev");
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("sends nothing until a role is chosen", async () => {
    const user = userEvent.setup();

    renderDialog();

    await user.click(screen.getByRole("button", { name: "Invite member" }));

    await user.type(screen.getByLabelText("Email"), "alex@northstar.dev");

    await user.click(screen.getByRole("button", { name: "Send invitation" }));

    await expect(
      screen.findByText("Choose a role")
    ).resolves.toBeInTheDocument();

    expect(OrganizationInvitations.create).not.toHaveBeenCalled();
  });

  it("never offers the owner role, which moves only by transfer", async () => {
    const user = userEvent.setup();

    renderDialog();

    await user.click(screen.getByRole("button", { name: "Invite member" }));

    await user.click(screen.getByRole("combobox", { name: "Role" }));

    await expect(
      screen.findByRole("option", { name: /Manager/u })
    ).resolves.toBeInTheDocument();

    expect(
      screen.queryByRole("option", { name: /Owner/u })
    ).not.toBeInTheDocument();
  });
});

async function chooseRole(
  user: ReturnType<typeof userEvent.setup>,
  name: RegExp
) {
  await user.click(screen.getByRole("combobox", { name: "Role" }));
  await user.click(await screen.findByRole("option", { name }));
}

function renderDialog() {
  const queryClient = new QueryClient({
    defaultOptions: { mutations: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <InviteMemberDialog organizationId="organization-1" />
    </QueryClientProvider>
  );
}
