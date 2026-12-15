import { QueryClientProvider, useMutation } from "@tanstack/react-query";
import { act, cleanup, renderHook } from "@testing-library/react";
import type { PropsWithChildren } from "react";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { authClient } from "@/lib/better-auth/auth-client";
import { createQueryClient } from "@/lib/query-client";

import { useRegister } from "./register/register.mutation";
import { useSignIn } from "./sign-in/sign-in.mutation";
import { useSignOut } from "./sign-out/sign-out.mutation";

const { navigate, signOut, signIn, signUp } = vi.hoisted(() => ({
  navigate: vi.fn<() => Promise<void>>(),
  signOut: vi.fn<typeof authClient.signOut>(),
  signIn: vi.fn<typeof authClient.signIn.email>(),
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
      signOut,
      signIn: { ...actual.authClient.signIn, email: signIn },
      signUp: { ...actual.authClient.signUp, email: signUp },
    },
  };
});

describe("account-transitions", () => {
  beforeEach(() => {
    vi.spyOn(toast, "success").mockReturnValue("");
    vi.spyOn(toast, "error").mockReturnValue("");
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  it.each(["sign-in", "sign-out", "register"])(
    "keeps the current document and cache after rejected %s",
    async (action) => {
      const failure = {
        data: null,
        error: { message: "Rejected", status: 401, statusText: "Unauthorized" },
      };

      signIn.mockResolvedValue(failure);
      signOut.mockResolvedValue(failure);
      signUp.mockResolvedValue(failure);
      const client = createQueryClient();
      client.setQueryData(["organizations"], ["A"]);

      function Wrapper({ children }: PropsWithChildren) {
        return (
          <QueryClientProvider client={client}>{children}</QueryClientProvider>
        );
      }

      const { result } = renderHook(
        () => ({
          login: useSignIn(),
          logout: useSignOut(),
          register: useRegister(),
        }),
        { wrapper: Wrapper }
      );

      await act(async () => {
        let operation: Promise<unknown>;

        if (action === "sign-out") {
          operation = result.current.logout.mutateAsync();
        } else if (action === "register") {
          operation = result.current.register.mutateAsync({
            email: "b@test.com",
            name: "B",
            password: "Password123!",
          });
        } else {
          operation = result.current.login.mutateAsync({
            email: "b@test.com",
            password: "Password123!",
          });
        }

        await expect(operation).rejects.toThrow("Rejected");
      });

      expect(client.getQueryData(["organizations"])).toStrictEqual(["A"]);
      expect(navigate).not.toHaveBeenCalled();
      expect(toast.success).not.toHaveBeenCalled();
      // Sign-in reports its failure inline above the form instead.
      expect(toast.error).toHaveBeenCalledTimes(action === "sign-in" ? 0 : 1);
      client.clear();
    }
  );

  it.each([
    {
      redirect: "/accept-invitation?invitationId=invite",
      destination: {
        to: "/accept-invitation",
        search: { invitationId: "invite" },
      },
    },
    {
      redirect: "https://untrusted.test/accept-invitation?invitationId=invite",
      destination: { to: "/dashboard" },
    },
  ])(
    "starts a fresh document after registration with redirect $redirect",
    async ({ redirect, destination }) => {
      signUp.mockResolvedValue({
        data: {
          token: "token",
          user: {
            id: "b",
            name: "B",
            email: "b@test.com",
            emailVerified: false,
            createdAt: new Date(),
            updatedAt: new Date(),
          },
        },
        error: null,
      });

      const client = createQueryClient();
      client.setQueryData(["organizations"], ["A"]);

      function Wrapper({ children }: PropsWithChildren) {
        return (
          <QueryClientProvider client={client}>{children}</QueryClientProvider>
        );
      }

      const { result } = renderHook(useRegister, { wrapper: Wrapper });

      await act(async () => {
        await result.current.mutateAsync({
          email: "b@test.com",
          name: "B",
          password: "Password123!",
          redirect,
        });
      });

      expect(client.getQueryData(["organizations"])).toBeUndefined();

      expect(navigate).toHaveBeenCalledExactlyOnceWith({
        ...destination,
        reloadDocument: true,
        replace: true,
      });

      client.clear();
    }
  );

  it("discards A's cache and boots a new document for sign-out and B's sign-in, isolating late work", async () => {
    signOut.mockResolvedValue({ data: { success: true }, error: null });

    signIn.mockResolvedValue({
      data: {
        redirect: false,
        token: "token-b",
        user: {
          id: "b",
          email: "b@test.com",
          emailVerified: true,
          name: "B",
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      },
      error: null,
    });

    const accountA = createQueryClient();
    accountA.setQueryData(["organizations"], ["A"]);
    const read = Promise.withResolvers<string[]>();

    const pendingRead = accountA
      .fetchQuery({ queryKey: ["late-read"], queryFn: () => read.promise })
      .catch(() => {});

    const write = Promise.withResolvers<string[]>();
    function A({ children }: PropsWithChildren) {
      return (
        <QueryClientProvider client={accountA}>{children}</QueryClientProvider>
      );
    }

    const logout = renderHook(useSignOut, { wrapper: A });

    const mutation = renderHook(
      () =>
        useMutation({
          mutationFn: () => write.promise,
          onSuccess: (data) => {
            accountA.setQueryData(["organizations"], data);
          },
        }),
      { wrapper: A }
    );

    let pendingWrite: Promise<unknown> | undefined;

    act(() => {
      pendingWrite = mutation.result.current.mutateAsync();
    });

    await act(async () => {
      await logout.result.current.mutateAsync();
    });

    expect(accountA.getQueryData(["organizations"])).toBeUndefined();

    expect(navigate).toHaveBeenLastCalledWith({
      to: "/",
      reloadDocument: true,
      replace: true,
    });

    const accountB = createQueryClient();
    function B({ children }: PropsWithChildren) {
      return (
        <QueryClientProvider client={accountB}>{children}</QueryClientProvider>
      );
    }

    const login = renderHook(useSignIn, { wrapper: B });

    await act(async () => {
      await login.result.current.mutateAsync({
        email: "b@test.com",
        password: "password",
      });
    });

    expect(navigate).toHaveBeenLastCalledWith({
      to: "/dashboard",
      reloadDocument: true,
      replace: true,
    });

    await act(async () => {
      read.resolve(["A"]);
      write.resolve(["A"]);
      await Promise.allSettled([pendingRead, pendingWrite]);
    });

    expect(accountB.getQueryData(["organizations"])).toBeUndefined();
    accountA.clear();
    accountB.clear();
  });
});
