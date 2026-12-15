import { Customers, DeliveryPlanning } from "@roadvant/api-client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { sdkResult } from "@/features/customers/test-utils/customer-fixture";
import { CreateDeliveryProvider } from "@/features/deliveries/create-delivery/create-delivery-provider";
import { seedActiveOrganization } from "@/features/organizations/test-utils/active-organization";

import { GlobalShortcuts } from "./global-shortcuts";

const { navigate } = vi.hoisted(() => ({
  navigate: vi.fn<() => Promise<void>>(),
}));

vi.mock(import("@tanstack/react-router"), async (importOriginal) => ({
  ...(await importOriginal()),
  useNavigate: () => navigate,
}));

function renderShortcuts(
  organizationId: string | null = "organization-1",
  role: "owner" | "dispatcher" = "owner"
) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  if (organizationId) {
    seedActiveOrganization(queryClient, { id: organizationId, role });
  }

  render(
    <QueryClientProvider client={queryClient}>
      <CreateDeliveryProvider organizationId={organizationId}>
        <GlobalShortcuts />
        <label>
          Notes
          <input />
        </label>
      </CreateDeliveryProvider>
    </QueryClientProvider>
  );
}

describe("global shortcuts", () => {
  beforeEach(() => {
    // What the new load dialog reads when it opens.
    vi.spyOn(DeliveryPlanning, "nextLoadNumber").mockResolvedValue(
      sdkResult({ loadNumber: "CRF-1" })
    );

    vi.spyOn(DeliveryPlanning, "recentCustomers").mockResolvedValue(
      sdkResult({ data: [] })
    );

    vi.spyOn(Customers, "list").mockResolvedValue(
      sdkResult({
        data: [],
        meta: { page: 1, pageSize: 20, total: 0, pageCount: 0 },
      })
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("opens the new load dialog on C", async () => {
    const user = userEvent.setup();
    renderShortcuts();

    await user.keyboard("c");

    await expect(
      screen.findByRole("dialog", { name: "New load" })
    ).resolves.toBeInTheDocument();
  });

  it("opens nothing on C for a role that cannot create deliveries", async () => {
    const user = userEvent.setup();
    renderShortcuts("organization-1", "dispatcher");

    await user.keyboard("c");

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("leaves C to the text field while typing", async () => {
    const user = userEvent.setup();
    renderShortcuts();

    await user.type(screen.getByLabelText("Notes"), "c");

    expect(screen.getByLabelText("Notes")).toHaveValue("c");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("ignores C with a modifier so copy keeps working", async () => {
    const user = userEvent.setup();
    renderShortcuts();

    await user.keyboard("{Meta>}c{/Meta}");

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
