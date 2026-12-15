import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { authKeys } from "@/features/auth/auth.queries";

import { AcceptInvitationPage } from "./accept-invitation-page";

const INVITATION_ID = "0a6a4d5e-9d0c-4b7e-8f6e-2f6f3a1b9c11";

type PublicInvitationAnswer =
  | { outcome: "gone" }
  | {
      outcome: "found";
      invitation: {
        hasAccount: boolean;
        invitedEmail: string;
        organizationName: string;
      };
    };

/** Renders the page for a signed-out visitor, with the loader's answer cached. */
function renderSignedOutInvitation(answer: PublicInvitationAnswer) {
  const queryClient = new QueryClient();

  queryClient.setQueryData(authKeys.publicInvitation(INVITATION_ID), answer);

  const rootRoute = createRootRoute({
    component: () => (
      <AcceptInvitationPage invitationId={INVITATION_ID} session={null} />
    ),
  });

  const router = createRouter({
    history: createMemoryHistory({ initialEntries: ["/"] }),
    routeTree: rootRoute,
  });

  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  );
}

function foundInvitation(hasAccount: boolean): PublicInvitationAnswer {
  return {
    invitation: {
      hasAccount,
      invitedEmail: "mara@cedarridge.test",
      organizationName: "Cedar Ridge Freight",
    },
    outcome: "found",
  };
}

/**
 * Where the page's action leads: its path, the invited address and the way
 * back. The action is a link drawn as a button, which is the role it reports.
 */
function destinationOf(link: HTMLElement) {
  const url = new URL(link.getAttribute("href") ?? "", "http://localhost");

  return {
    invitedEmail: url.searchParams.get("invitedEmail"),
    path: url.pathname,
    redirect: url.searchParams.get("redirect"),
  };
}

const backToInvitation = `/accept-invitation?invitationId=${INVITATION_ID}`;

describe("the invitation page before signing in", () => {
  it("names the company and sends an address without an account to sign up with it", async () => {
    renderSignedOutInvitation(foundInvitation(false));

    await expect(
      screen.findByRole("heading", { name: "Cedar Ridge Freight" })
    ).resolves.toBeVisible();

    expect(
      destinationOf(
        screen.getByRole("button", { name: "Create account to accept" })
      )
    ).toStrictEqual({
      invitedEmail: "mara@cedarridge.test",
      path: "/register",
      redirect: backToInvitation,
    });
  });

  it("sends an address that already has an account to sign in with it", async () => {
    renderSignedOutInvitation(foundInvitation(true));

    expect(
      destinationOf(
        await screen.findByRole("button", { name: "Sign in to accept" })
      )
    ).toStrictEqual({
      invitedEmail: "mara@cedarridge.test",
      path: "/",
      redirect: backToInvitation,
    });
  });

  it("says a finished invitation is no longer valid instead of offering to accept it", async () => {
    renderSignedOutInvitation({ outcome: "gone" });

    await expect(
      screen.findByRole("heading", {
        name: "This invitation is no longer valid",
      })
    ).resolves.toBeVisible();

    expect(
      screen.queryByRole("button", { name: /to accept$/u })
    ).not.toBeInTheDocument();
  });
});
