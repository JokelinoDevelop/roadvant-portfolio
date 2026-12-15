import { Legal, Users } from "@roadvant/api-client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRouter } from "@tanstack/react-router";
import { act, renderHook } from "@testing-library/react";
import type { PropsWithChildren } from "react";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { routeTree } from "@/routeTree.gen";

import { useAcceptLegal } from "./accept-legal.mutation";

const { navigate } = vi.hoisted(() => ({
  navigate: vi.fn<() => Promise<void>>(),
}));

vi.mock(import("@tanstack/react-router"), async (importOriginal) => ({
  ...(await importOriginal()),
  useNavigate: () => navigate,
}));

vi.mock(import("@/lib/better-auth/auth-client"), async (importOriginal) => {
  const actual = await importOriginal();

  // SAFETY: The guards read only the active organization, the role and the email.
  const session = {
    data: {
      session: { activeOrganizationId: null },
      user: { email: "admin@test.com", role: "admin" },
    },
    error: null,
  } as Awaited<ReturnType<typeof actual.authClient.getSession>>;

  const getSession = vi
    .fn<typeof actual.authClient.getSession>()
    .mockResolvedValue(session);

  const authClient = new Proxy(actual.authClient, {
    get(_target, property) {
      if (property === "getSession") {
        return getSession;
      }
    },
  });

  return { ...actual, authClient };
});

function sdkResponse<TData>(data: TData) {
  return {
    data,
    request: new Request("http://localhost"),
    response: new Response(),
  };
}

const currentVersions = {
  termsVersion: "2030-01-01",
  privacyVersion: "2030-01-02",
};

function createQueryClient() {
  return new QueryClient({ defaultOptions: { queries: { retry: false } } });
}

/** Opens a page inside the app and reports where the guards settled. */
async function openInApp(queryClient: QueryClient) {
  const router = createRouter({
    context: { queryClient },
    history: createMemoryHistory({ initialEntries: ["/users?page=2"] }),
    routeTree,
  });

  await router.load();

  return router.state.location;
}

function wrapperFor(queryClient: QueryClient) {
  return function Wrapper({ children }: PropsWithChildren) {
    return (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
  };
}

describe("terms acceptance gate", () => {
  beforeEach(() => {
    // A platform admin outside any organization: nothing but the gate redirects.
    vi.spyOn(Users, "getLoggedInUserOrganizations").mockResolvedValue(
      sdkResponse([])
    );

    vi.spyOn(toast, "error").mockReturnValue("");
  });

  afterEach(() => {
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  it("sends a user who has not accepted to review, then lets them in once accepted", async () => {
    vi.spyOn(Legal, "get").mockResolvedValue(
      sdkResponse({ hasAcceptedCurrent: false, current: currentVersions })
    );

    const accept = vi
      .spyOn(Legal, "accept")
      .mockResolvedValue(
        sdkResponse({ hasAcceptedCurrent: true, current: currentVersions })
      );

    const queryClient = createQueryClient();

    const blocked = await openInApp(queryClient);

    expect(blocked.pathname).toBe("/legal/accept");
    expect({ ...blocked.search }).toStrictEqual({ redirect: "/users?page=2" });

    const { result } = renderHook(
      () => useAcceptLegal(currentVersions, "/users?page=2"),
      {
        wrapper: wrapperFor(queryClient),
      }
    );

    await act(() => result.current.mutateAsync());

    expect(accept).toHaveBeenCalledWith(
      expect.objectContaining({ body: currentVersions })
    );

    expect(navigate).toHaveBeenCalledWith({
      href: "/users?page=2",
      replace: true,
    });

    const released = await openInApp(queryClient);

    expect(released.pathname).toBe("/users");
    queryClient.clear();
  });

  it("keeps a failed acceptance on the review screen", async () => {
    vi.spyOn(Legal, "accept").mockRejectedValue(new Error("Terms changed"));
    const queryClient = createQueryClient();

    const { result } = renderHook(() => useAcceptLegal(currentVersions), {
      wrapper: wrapperFor(queryClient),
    });

    await act(async () => {
      await expect(result.current.mutateAsync()).rejects.toThrow(
        "Terms changed"
      );
    });

    expect(navigate).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith("Terms changed");
    queryClient.clear();
  });
});
