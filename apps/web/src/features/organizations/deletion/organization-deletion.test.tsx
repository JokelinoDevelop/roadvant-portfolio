import {
  OrganizationDeletion,
  OrganizationExport,
  Users,
} from "@roadvant/api-client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Suspense } from "react";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useActiveOrganization } from "../organization-picker/use-active-organization";
import { OrganizationDangerZone } from "./organization-danger-zone";
import { OrganizationDeletionBanner } from "./organization-deletion-banner";

vi.mock(import("@/lib/better-auth/auth-client"), async (importOriginal) => {
  const actual = await importOriginal();

  // SAFETY: the organization hooks read only the active organization id.
  const session = {
    data: {
      session: { activeOrganizationId: "organization-1" },
      user: {},
    },
    error: null,
  } as Awaited<ReturnType<typeof actual.authClient.getSession>>;

  const getSession = vi
    .fn<typeof actual.authClient.getSession>()
    .mockResolvedValue(session);

  const authClient = {
    ...actual.authClient,
    getSession,
    organization: actual.authClient.organization,
  };

  return { ...actual, authClient };
});

const SCHEDULED_FOR = "2026-12-17T12:00:00.000Z";

function organization(deletionScheduledFor: string | null) {
  return {
    id: "organization-1",
    logo: null,
    name: "Northstar Freight",
    role: "owner" as const,
    slug: "northstar-freight",
    timeZone: "America/Chicago",
    autoStopProgressEnabled: true,
    approachEmailsEnabled: false,
    delayEmailsEnabled: false,
    contactPhone: null,
    contactEmail: null,
    deletionScheduledFor,
  };
}

function sdkResponse<TData>(data: TData) {
  return {
    data,
    request: new Request("http://localhost"),
    response: new Response(),
  };
}

function noContentResponse() {
  return {
    data: undefined,
    request: new Request("http://localhost"),
    response: new Response(null, { status: 204 }),
  };
}

/** The settings section and the shell banner, as an owner sees them. */
function OwnerView() {
  const { activeOrganization } = useActiveOrganization();

  return (
    <>
      <OrganizationDeletionBanner />
      {activeOrganization ? (
        <OrganizationDangerZone organization={activeOrganization} />
      ) : null}
    </>
  );
}

describe("organization deletion", () => {
  beforeEach(() => {
    vi.spyOn(toast, "success").mockReturnValue("");
    vi.spyOn(toast, "error").mockReturnValue("");

    vi.spyOn(OrganizationExport, "getLatest").mockResolvedValue(
      sdkResponse({ export: null })
    );
  });

  afterEach(() => {
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  it("schedules with the name and code, shows the banner, and cancelling restores", async () => {
    const listOrganizations = vi
      .spyOn(Users, "getLoggedInUserOrganizations")
      .mockResolvedValue(sdkResponse([organization(null)]));

    vi.spyOn(OrganizationDeletion, "sendCode").mockResolvedValue(
      noContentResponse()
    );

    const schedule = vi
      .spyOn(OrganizationDeletion, "schedule")
      .mockImplementation(() => {
        listOrganizations.mockResolvedValue(
          sdkResponse([organization(SCHEDULED_FOR)])
        );

        return Promise.resolve(
          sdkResponse({
            deletionRequestedAt: "2026-11-17T12:00:00.000Z",
            deletionScheduledFor: SCHEDULED_FOR,
          })
        );
      });

    const cancel = vi
      .spyOn(OrganizationDeletion, "cancel")
      .mockImplementation(() => {
        listOrganizations.mockResolvedValue(sdkResponse([organization(null)]));

        return Promise.resolve(
          sdkResponse({ deletionRequestedAt: null, deletionScheduledFor: null })
        );
      });

    const user = userEvent.setup();

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <Suspense fallback={null}>
          <OwnerView />
        </Suspense>
      </QueryClientProvider>
    );

    await user.click(
      await screen.findByRole("button", { name: "Delete organization" })
    );

    await user.type(
      screen.getByLabelText("Type Northstar Freight to confirm"),
      "Northstar Freight"
    );

    await user.click(screen.getByRole("button", { name: "Email me a code" }));
    await user.type(screen.getByLabelText("Code from the email"), "123456");
    await user.click(screen.getByRole("button", { name: "Schedule deletion" }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Northstar Freight will be deleted on December 17, 2026"
      );
    });

    expect(schedule).toHaveBeenCalledWith(
      expect.objectContaining({
        body: { code: "123456", name: "Northstar Freight" },
      })
    );

    const [bannerCancel] = screen.getAllByRole("button", {
      name: "Cancel deletion",
    });

    if (!bannerCancel) {
      throw new Error("Cancel button missing");
    }

    await user.click(bannerCancel);

    await waitFor(() => {
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });

    expect(cancel).toHaveBeenCalledOnce();

    expect(
      screen.getByRole("button", { name: "Delete organization" })
    ).toBeInTheDocument();

    queryClient.clear();
  });
});
