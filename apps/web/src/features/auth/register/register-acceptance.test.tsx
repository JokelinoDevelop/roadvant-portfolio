import { Legal } from "@roadvant/api-client";
import { QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import type { PropsWithChildren } from "react";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { authClient } from "@/lib/better-auth/auth-client";
import { createQueryClient } from "@/lib/query-client";

import { useRegister } from "./register.mutation";

const { navigate, signUp } = vi.hoisted(() => ({
  navigate: vi.fn<() => Promise<void>>(),
  signUp: vi.fn<typeof authClient.signUp.email>(),
}));

vi.mock(import("@tanstack/react-router"), async (importOriginal) => ({
  ...(await importOriginal()),
  useNavigate: () => navigate,
}));

vi.mock(import("@/lib/better-auth/auth-client"), async (importOriginal) => {
  const actual = await importOriginal();

  return {
    ...actual,
    authClient: {
      ...actual.authClient,
      signUp: { ...actual.authClient.signUp, email: signUp },
    },
  };
});

const current = { termsVersion: "2030-01-01", privacyVersion: "2030-01-02" };

function sdkResponse<TData>(data: TData) {
  return {
    data,
    request: new Request("http://localhost"),
    response: new Response(),
  };
}

async function register() {
  const client = createQueryClient();

  function Wrapper({ children }: PropsWithChildren) {
    return (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
  }

  const { result } = renderHook(useRegister, { wrapper: Wrapper });

  await act(async () => {
    await result.current.mutateAsync({
      email: "new@test.com",
      name: "New",
      password: "Password123!",
    });
  });

  client.clear();
}

describe("registration terms acceptance", () => {
  beforeEach(() => {
    signUp.mockResolvedValue({
      data: {
        token: "token",
        user: {
          id: "new",
          name: "New",
          email: "new@test.com",
          emailVerified: false,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      },
      error: null,
    });

    vi.spyOn(toast, "success").mockReturnValue("");

    vi.spyOn(Legal, "get").mockResolvedValue(
      sdkResponse({ hasAcceptedCurrent: false, current })
    );
  });

  afterEach(() => {
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  it("records acceptance of the versions the API publishes", async () => {
    const accept = vi
      .spyOn(Legal, "accept")
      .mockResolvedValue(sdkResponse({ hasAcceptedCurrent: true, current }));

    await register();

    expect(accept).toHaveBeenCalledWith(
      expect.objectContaining({ body: current })
    );

    expect(navigate).toHaveBeenCalledOnce();
  });

  it("still signs the new user in when recording fails, leaving it to the gate", async () => {
    vi.spyOn(Legal, "accept").mockRejectedValue(new Error("Offline"));

    const reportError = vi
      .spyOn(globalThis, "reportError")
      .mockImplementation(() => {});

    await register();

    expect(reportError).toHaveBeenCalledOnce();
    expect(navigate).toHaveBeenCalledOnce();
  });
});
