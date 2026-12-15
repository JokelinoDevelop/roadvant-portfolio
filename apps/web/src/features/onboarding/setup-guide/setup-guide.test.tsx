import type { SetupProgressResponseDtoOutput } from "@roadvant/api-client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { seedActiveOrganization } from "@/features/organizations/test-utils/active-organization";
import { teamsKeys } from "@/features/team/teams/teams.queries";

import { SetupGuide } from "./setup-guide";
import { setupGuideKeys } from "./setup-guide.queries";

vi.mock(import("@tanstack/react-router"), async (importOriginal) => ({
  ...(await importOriginal()),
  useNavigate: () => vi.fn<() => Promise<void>>(),
}));

const lastStepLeft: SetupProgressResponseDtoOutput = {
  dismissedAt: null,
  hasCarrierOrDriver: true,
  hasCustomer: true,
  hasDelivery: true,
  hasDriverRequest: true,
  hasTeammate: false,
  latestDeliveryId: null,
};

describe("the setup guide", () => {
  it("keeps a step's dialog when finishing the step removes the guide", async () => {
    const user = userEvent.setup();

    const client = new QueryClient({
      defaultOptions: { queries: { staleTime: Infinity } },
    });

    seedActiveOrganization(client, { id: "org", role: "owner" });
    client.setQueryData(teamsKeys.list("org"), []);
    client.setQueryData(setupGuideKeys.progress("org"), lastStepLeft);

    render(
      <QueryClientProvider client={client}>
        <SetupGuide organizationId="org" />
      </QueryClientProvider>
    );

    await user.click(screen.getByRole("button", { name: "Invite teammate" }));

    const dialog = await screen.findByRole("dialog", {
      name: "Invite a member",
    });

    // The invitation's save refreshes the progress before the dialog closes.
    client.setQueryData(setupGuideKeys.progress("org"), {
      ...lastStepLeft,
      hasTeammate: true,
    });

    // By text: the open dialog hides the page behind it from role queries.
    await waitFor(() =>
      expect(screen.queryByText("Get set up")).not.toBeInTheDocument()
    );

    expect(screen.getByRole("dialog", { name: "Invite a member" })).toBe(
      dialog
    );
  });
});
