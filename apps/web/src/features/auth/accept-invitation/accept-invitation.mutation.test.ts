import { beforeEach, describe, expect, it, vi } from "vitest";

import type { authClient } from "@/lib/better-auth/auth-client";

import { acceptInvitation as acceptInvitationRequest } from "./accept-invitation.mutation";

const { acceptInvitation } = vi.hoisted(() => ({
  acceptInvitation: vi.fn<typeof authClient.organization.acceptInvitation>(),
}));

vi.mock(import("@/lib/better-auth/auth-client"), async (importOriginal) => {
  const actual = await importOriginal();

  return {
    ...actual,
    authClient: {
      ...actual.authClient,
      organization: {
        ...actual.authClient.organization,
        acceptInvitation,
      },
    },
  };
});

describe(acceptInvitationRequest, () => {
  beforeEach(() => {
    acceptInvitation.mockReset();
  });

  it("accepts the invitation identified by the email-link token", async () => {
    const response = {
      invitation: {
        id: "invite-123",
        status: "accepted" as const,
        organizationId: "organization-123",
        email: "driver@example.test",
        role: "member" as const,
        inviterId: "inviter-123",
        createdAt: new Date("2026-01-01"),
        expiresAt: new Date("2026-01-02"),
      },
      member: {
        id: "member-123",
        organizationId: "organization-123",
        userId: "user-123",
        role: "member",
        createdAt: new Date("2026-01-01"),
      },
    };

    acceptInvitation.mockResolvedValue({ data: response, error: null });

    await expect(acceptInvitationRequest("invite-123")).resolves.toStrictEqual(
      response
    );

    expect(acceptInvitation).toHaveBeenCalledWith({
      invitationId: "invite-123",
    });
  });

  it("preserves Better Auth's invitation error message", async () => {
    acceptInvitation.mockResolvedValue({
      data: null,
      error: {
        message: "Invitation not found",
        status: 400,
        statusText: "Bad Request",
      },
    });

    await expect(
      acceptInvitationRequest("expired-invite")
    ).rejects.toMatchObject({
      message: "Invitation not found",
      status: 400,
    });
  });
});
