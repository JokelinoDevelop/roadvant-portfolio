import { Legal } from "@roadvant/api-client";
import { onlineManager, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, renderHook } from "@testing-library/react";
import type { PropsWithChildren } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { authClient } from "@/lib/auth-client";
import { createQueryClient } from "@/lib/tanstack-query/query-client";

import { isAccountInSetup, useSignUpSetupStore } from "./sign-up-setup.store";
import { useSignUp } from "./sign-up.mutation";

type AuthClient = typeof authClient;

const auth = vi.hoisted(() => ({
  signUp: vi.fn<AuthClient["signUp"]["email"]>(),
}));

// oxlint-disable-next-line vitest/prefer-import-in-mock -- Better Auth is the external request boundary.
vi.mock("@/lib/auth-client", () => ({
  authClient: { signUp: { email: auth.signUp } },
}));

const input = {
  name: "  Dana Driver ",
  email: "Dana@Test.com",
  password: "Secret1!",
};

let queryClient: ReturnType<typeof createQueryClient>;

function Wrapper({ children }: PropsWithChildren) {
  return (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}

/** Submits once and returns the thrown error, or null on success. */
async function submit() {
  const { result } = renderHook(() => useSignUp(), { wrapper: Wrapper });

  return await act(async () => {
    try {
      await result.current.mutateAsync(input);

      return null;
    } catch (error) {
      return error instanceof Error ? error : new Error(String(error));
    }
  });
}

describe("setup scope", () => {
  it("opens setup only for the account that signed up", () => {
    expect(isAccountInSetup("dana@test.com", "Dana@Test.com")).toBeTruthy();
    // Another account signing in after the first one's session was lost.
    expect(isAccountInSetup("dana@test.com", "sam@test.com")).toBeFalsy();
    expect(isAccountInSetup(null, "dana@test.com")).toBeFalsy();
  });
});

const current = { termsVersion: "2030-01-01", privacyVersion: "2030-01-02" };

function sdkResponse<TData>(data: TData) {
  return {
    data,
    request: new Request("http://localhost"),
    response: new Response(),
  };
}

function signUpSucceeds() {
  // SAFETY: the hook only checks `error`; it never reads the success payload.
  auth.signUp.mockResolvedValueOnce({
    data: { token: null, user: {} },
    error: null,
  } as Awaited<ReturnType<AuthClient["signUp"]["email"]>>);
}

describe("driver sign-up", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.restoreAllMocks();

    vi.spyOn(Legal, "get").mockResolvedValue(
      sdkResponse({ hasAcceptedCurrent: false, current })
    );

    vi.spyOn(Legal, "accept").mockResolvedValue(
      sdkResponse({ hasAcceptedCurrent: true, current })
    );

    queryClient = createQueryClient();
    onlineManager.setOnline(true);
    useSignUpSetupStore.getState().finishSetup();
  });

  afterEach(() => {
    cleanup();
    onlineManager.setOnline(true);
  });

  it("creates the account with a trimmed name and keeps the driver in setup", async () => {
    auth.signUp.mockImplementationOnce(() => {
      // Better Auth refreshes the session right after this resolves; setup
      // must already be on so the navigator opens the setup steps, not the app.
      expect(useSignUpSetupStore.getState().setupEmail).toBe("dana@test.com");

      // SAFETY: the hook only checks `error`; it never reads the success payload.
      return Promise.resolve({
        data: { token: null, user: {} },
        error: null,
      } as Awaited<ReturnType<AuthClient["signUp"]["email"]>>);
    });

    const failure = await submit();

    expect(failure).toBeNull();

    expect(auth.signUp).toHaveBeenCalledExactlyOnceWith({
      email: "Dana@Test.com",
      name: "Dana Driver",
      password: "Secret1!",
    });

    expect(useSignUpSetupStore.getState().setupEmail).toBe("dana@test.com");
  });

  it.each([
    [
      { code: "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL", status: 422 },
      "An account with this email already exists. Sign in instead.",
    ],
    [{ status: 429 }, "Too many attempts. Wait a minute before trying again."],
    [{ message: "Password too short", status: 400 }, "Password too short"],
  ])("reports %o and leaves setup off", async (authError, message) => {
    auth.signUp.mockResolvedValueOnce({
      data: null,
      error: { statusText: "", ...authError },
    });

    const failure = await submit();

    expect(failure?.message).toBe(message);
    // A stale flag would send the next account that signs in into setup.
    expect(useSignUpSetupStore.getState().setupEmail).toBeNull();
  });

  it("records acceptance of the versions the API publishes", async () => {
    signUpSucceeds();

    await expect(submit()).resolves.toBeNull();

    expect(Legal.accept).toHaveBeenCalledWith(
      expect.objectContaining({ body: current })
    );
  });

  it("still creates the account when recording acceptance fails", async () => {
    signUpSucceeds();
    vi.mocked(Legal.accept).mockRejectedValueOnce(new Error("Offline"));
    vi.spyOn(console, "warn").mockImplementation(() => {});

    await expect(submit()).resolves.toBeNull();
    expect(useSignUpSetupStore.getState().setupEmail).toBe("dana@test.com");
  });

  it("refuses to submit offline", async () => {
    onlineManager.setOnline(false);

    const failure = await submit();

    expect(failure?.message).toMatch(/offline/u);
    expect(auth.signUp).not.toHaveBeenCalled();
    expect(useSignUpSetupStore.getState().setupEmail).toBeNull();
  });
});
