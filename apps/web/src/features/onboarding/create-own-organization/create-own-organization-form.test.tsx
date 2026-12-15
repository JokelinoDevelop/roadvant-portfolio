import { configureApiClient } from "@roadvant/api-client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CreateOwnOrganizationForm } from "./create-own-organization-form";

const ORGANIZATION_ID = "00000000-0000-4000-8000-0000000000aa";

const { navigate, fetchRequest } = vi.hoisted(() => {
  const transport = vi.fn<typeof fetch>();
  // Better Auth captures fetch when its client is created.
  vi.stubGlobal("fetch", transport);

  return { navigate: vi.fn<() => Promise<void>>(), fetchRequest: transport };
});

vi.mock(import("@tanstack/react-router"), async (importOriginal) => ({
  ...(await importOriginal()),
  useNavigate: () => navigate,
}));

vi.mock(import("@tanstack/react-start/server"), async (importOriginal) => {
  const actual = await importOriginal();

  return {
    ...actual,
    getRequestHeader: vi
      .fn<typeof actual.getRequestHeader>()
      .mockReturnValue(""),
  };
});

type RecordedRequest = { body: unknown; path: string };

/** Answers each API path from `responses` and records what was sent. */
function respondWith(responses: Record<string, () => Response>) {
  const requests: RecordedRequest[] = [];

  fetchRequest.mockImplementation(async (input, init) => {
    const request = new Request(input, init);
    const path = new URL(request.url).pathname;
    const respond = responses[path];

    if (!respond) {
      throw new Error(`Unexpected request to ${path}`);
    }

    requests.push({ body: await request.json(), path });

    return respond();
  });

  return requests;
}

function createdOrganizationResponse() {
  return Response.json(
    {
      createdAt: "2026-11-16T10:00:00.000Z",
      id: ORGANIZATION_ID,
      logo: null,
      name: "Northstar Freight",
      slug: "northstar-freight",
    },
    { status: 201 }
  );
}

function renderForm() {
  const queryClient = new QueryClient();
  const rootRoute = createRootRoute({ component: CreateOwnOrganizationForm });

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

async function submitCompanyName(name: string) {
  const user = userEvent.setup();

  await user.type(
    await screen.findByRole("textbox", { name: "Company name" }),
    name
  );

  await user.click(screen.getByRole("button", { name: "Create organization" }));

  return user;
}

describe(CreateOwnOrganizationForm, () => {
  beforeEach(() => {
    fetchRequest.mockReset();
    vi.stubGlobal("fetch", fetchRequest);
    configureApiClient({ baseUrl: "http://api.test" });
    vi.spyOn(toast, "error").mockReturnValue("");
    vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.clearAllMocks();
  });

  it("creates the organization in the browser's zone, makes it active and opens deliveries", async () => {
    const requests = respondWith({
      "/api/auth/organization/set-active": () =>
        Response.json({ id: ORGANIZATION_ID }),
      "/api/v1/organizations/own": createdOrganizationResponse,
    });

    renderForm();
    await submitCompanyName("  Northstar Freight ");

    await waitFor(() =>
      expect(navigate).toHaveBeenCalledExactlyOnceWith({
        reloadDocument: true,
        replace: true,
        to: "/deliveries",
      })
    );

    expect(requests).toStrictEqual([
      {
        body: {
          name: "Northstar Freight",
          timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        },
        path: "/api/v1/organizations/own",
      },
      {
        body: { organizationId: ORGANIZATION_ID },
        path: "/api/auth/organization/set-active",
      },
    ]);
  });

  it("points a user who already belongs to an organization at deliveries", async () => {
    respondWith({
      "/api/v1/organizations/own": () =>
        Response.json(
          {
            message: "You already belong to an organization.",
            statusCode: 409,
          },
          { status: 409 }
        ),
    });

    renderForm();
    await submitCompanyName("Northstar Freight");

    await expect(screen.findByRole("alert")).resolves.toHaveTextContent(
      "You already belong to an organization."
    );

    expect(
      screen.getByRole("link", { name: "Go to deliveries" })
    ).toHaveAttribute("href", "/deliveries");

    expect(toast.error).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
  });

  it("retries only making the organization active after that step failed", async () => {
    const setActive = vi
      .fn<() => Response>()
      .mockReturnValueOnce(
        Response.json({ message: "Session expired" }, { status: 500 })
      )
      .mockReturnValueOnce(Response.json({ id: ORGANIZATION_ID }));

    const requests = respondWith({
      "/api/auth/organization/set-active": setActive,
      "/api/v1/organizations/own": createdOrganizationResponse,
    });

    renderForm();
    const user = await submitCompanyName("Northstar Freight");

    await waitFor(() => expect(toast.error).toHaveBeenCalledOnce());
    expect(navigate).not.toHaveBeenCalled();

    await user.click(
      screen.getByRole("button", { name: "Create organization" })
    );

    await waitFor(() => expect(navigate).toHaveBeenCalledOnce());

    expect(requests.map(({ path }) => path)).toStrictEqual([
      "/api/v1/organizations/own",
      "/api/auth/organization/set-active",
      "/api/auth/organization/set-active",
    ]);
  });
});
