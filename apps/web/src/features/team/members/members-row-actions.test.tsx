import { OrganizationMembers } from "@roadvant/api-client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { seedActiveOrganization } from "@/features/organizations/test-utils/active-organization";

import type { TeamMember } from "../team.types";
import { MembersRowActions } from "./members-row-actions";

const member: TeamMember = {
  createdAt: "2026-09-01T10:00:00.000Z",
  id: "membership-1",
  organizationId: "organization-1",
  role: "owner",
  user: {
    email: "maya@roadvant.app",
    id: "user-1",
    image: null,
    name: "Maya Chen",
  },
  userId: "user-1",
  teams: [],
  customerAccess: "all",
};

describe(MembersRowActions, () => {
  beforeEach(() => {
    vi.restoreAllMocks();

    vi.spyOn(OrganizationMembers, "remove").mockResolvedValue({
      data: member,
      request: new Request("http://localhost"),
      response: new Response(),
    });
  });

  it("asks for confirmation before removing a member", async () => {
    const user = userEvent.setup();

    renderRowActions();

    await user.click(
      screen.getByRole("button", { name: "Actions for Maya Chen" })
    );

    await user.click(
      await screen.findByRole("menuitem", { name: "Remove from organization" })
    );

    expect(
      screen.getByRole("heading", {
        name: "Remove Maya from the organization?",
      })
    ).toBeInTheDocument();

    expect(screen.getByText("maya@roadvant.app")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Remove member" }));

    await vi.waitFor(() => {
      expect(OrganizationMembers.remove).toHaveBeenCalledWith({
        path: { memberId: member.id },
        throwOnError: true,
      });
    });

    expect(
      screen.queryByRole("heading", {
        name: "Remove Maya from the organization?",
      })
    ).not.toBeInTheDocument();
  });

  it("offers a manager neither a role change nor removal for an owner", async () => {
    const user = userEvent.setup();

    renderRowActions("manager");

    await user.click(
      screen.getByRole("button", { name: "Actions for Maya Chen" })
    );

    await expect(
      screen.findByRole("menuitem", { name: "Copy email" })
    ).resolves.toBeInTheDocument();

    expect(
      screen.queryByRole("menuitem", { name: "Change role" })
    ).not.toBeInTheDocument();

    expect(
      screen.queryByRole("menuitem", { name: "Remove from organization" })
    ).not.toBeInTheDocument();
  });

  it("offers a dispatcher only copying the email of a member", async () => {
    const user = userEvent.setup();

    renderRowActions("dispatcher", { ...member, role: "broker" });

    await user.click(
      screen.getByRole("button", { name: "Actions for Maya Chen" })
    );

    await expect(
      screen.findByRole("menuitem", { name: "Copy email" })
    ).resolves.toBeInTheDocument();

    expect(
      screen.queryByRole("menuitem", { name: "Change role" })
    ).not.toBeInTheDocument();

    expect(
      screen.queryByRole("menuitem", { name: "Change customer access" })
    ).not.toBeInTheDocument();

    expect(
      screen.queryByRole("menuitem", { name: "Remove from organization" })
    ).not.toBeInTheDocument();
  });
});

function renderRowActions(
  actorRole: "owner" | "manager" | "dispatcher" = "owner",
  subject: TeamMember = member
) {
  const queryClient = new QueryClient({
    defaultOptions: { mutations: { retry: false } },
  });

  seedActiveOrganization(queryClient, {
    id: member.organizationId,
    role: actorRole,
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MembersRowActions member={subject} />
    </QueryClientProvider>
  );
}
