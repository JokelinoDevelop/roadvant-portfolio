import { OrganizationInvitations } from "@roadvant/api-client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { PendingInvitationsCard } from "./pending-invitations-card";

const invitation = {
  createdAt: "2026-09-20T12:00:00.000Z",
  email: "alex@northstar.dev",
  expiresAt: "2026-09-22T12:00:00.000Z",
  id: "invitation-1",
  inviterId: "user-1",
  organizationId: "organization-1",
  role: "dispatcher" as const,
  status: "pending" as const,
  customerAccess: "all" as const,
  teams: [],
};

describe("pending invitations", () => {
  beforeEach(() => {
    vi.restoreAllMocks();

    vi.spyOn(OrganizationInvitations, "list").mockResolvedValue({
      data: [invitation],
      request: new Request("http://localhost"),
      response: new Response(),
    });

    vi.spyOn(OrganizationInvitations, "resend").mockResolvedValue({
      data: { ...invitation, expiresAt: "2026-09-29T12:00:00.000Z" },
      request: new Request("http://localhost"),
      response: new Response(),
    });

    vi.spyOn(OrganizationInvitations, "cancel").mockResolvedValue({
      data: undefined,
      request: new Request("http://localhost"),
      response: new Response(null, { status: 204 }),
    });

    vi.spyOn(toast, "error").mockReturnValue("");
    vi.spyOn(toast, "success").mockReturnValue("");
  });

  it("displays pending invitations returned by the API", async () => {
    renderCard();

    await expect(
      screen.findByText("alex@northstar.dev")
    ).resolves.toBeInTheDocument();

    expect(screen.getByText("Dispatcher")).toBeInTheDocument();
  });

  it("resends the selected invitation only after confirmation and refreshes server data", async () => {
    const user = userEvent.setup();
    renderCard();

    await user.click(
      await screen.findByRole("button", {
        name: "Resend invitation to alex@northstar.dev",
      })
    );

    expect(
      screen.getByRole("heading", {
        name: "Resend invitation?",
      })
    ).toBeInTheDocument();

    expect(OrganizationInvitations.resend).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Resend" }));

    await waitFor(() => {
      expect(OrganizationInvitations.resend).toHaveBeenCalledWith({
        headers: { "Idempotency-Key": expect.any(String) },
        path: { invitationId: invitation.id },
        throwOnError: true,
      });
    });

    await expect(
      screen.findByText("alex@northstar.dev")
    ).resolves.toBeInTheDocument();
  });

  it("keeps the resend confirmation open and shows an error when resend fails", async () => {
    const user = userEvent.setup();

    vi.mocked(OrganizationInvitations.resend).mockRejectedValue(
      new Error("Unable to resend invitation.")
    );

    renderCard();

    await user.click(
      await screen.findByRole("button", {
        name: "Resend invitation to alex@northstar.dev",
      })
    );

    await user.click(screen.getByRole("button", { name: "Resend" }));

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith("Unable to resend invitation.");
    });

    expect(
      screen.getByRole("heading", {
        name: "Resend invitation?",
      })
    ).toBeInTheDocument();
  });

  it("removes an invitation only after cancellation is confirmed and succeeds", async () => {
    const user = userEvent.setup();

    // The first fetch returns the invitation; the post-cancel refetch must
    // observe the server without it.
    vi.mocked(OrganizationInvitations.list).mockResolvedValue({
      data: [],
      request: new Request("http://localhost"),
      response: new Response(),
    });

    vi.mocked(OrganizationInvitations.list).mockResolvedValueOnce({
      data: [invitation],
      request: new Request("http://localhost"),
      response: new Response(),
    });

    renderCard();

    await user.click(
      await screen.findByRole("button", {
        name: "Cancel invitation to alex@northstar.dev",
      })
    );

    expect(
      screen.getByRole("heading", {
        name: "Cancel invitation?",
      })
    ).toBeInTheDocument();

    expect(OrganizationInvitations.cancel).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Cancel invitation" }));

    await waitFor(() => {
      expect(OrganizationInvitations.cancel).toHaveBeenCalledWith({
        path: { invitationId: invitation.id },
        throwOnError: true,
      });
    });

    await waitFor(() => {
      expect(screen.queryByText("alex@northstar.dev")).not.toBeInTheDocument();
    });

    expect(screen.getByText("No pending invitations")).toBeInTheDocument();
  });

  it("keeps the row and confirmation open when cancellation fails", async () => {
    const user = userEvent.setup();

    vi.mocked(OrganizationInvitations.cancel).mockRejectedValue(
      new Error("Unable to cancel invitation.")
    );

    renderCard();

    await user.click(
      await screen.findByRole("button", {
        name: "Cancel invitation to alex@northstar.dev",
      })
    );

    await user.click(screen.getByRole("button", { name: "Cancel invitation" }));

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith("Unable to cancel invitation.");
    });

    expect(screen.getAllByText("alex@northstar.dev").length).toBeGreaterThan(0);

    expect(
      screen.getByRole("heading", {
        name: "Cancel invitation?",
      })
    ).toBeInTheDocument();
  });
});

function renderCard() {
  const queryClient = new QueryClient({
    defaultOptions: { mutations: { retry: false }, queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <PendingInvitationsCard organizationId="organization-1" />
    </QueryClientProvider>
  );
}
