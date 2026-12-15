import { ApiError } from "@roadvant/api-client";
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

import { authClient } from "@/lib/better-auth/auth-client";

import { SignInForm } from "./sign-in-form";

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

describe("sign-in transport failures", () => {
  beforeEach(() => {
    fetchRequest.mockReset();
    vi.stubGlobal("fetch", fetchRequest);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.clearAllMocks();
  });

  it("normalizes a network failure into the error consumed by form boundaries", async () => {
    fetchRequest.mockRejectedValue(new TypeError("Failed to fetch"));

    await expect(
      authClient.signIn.email({ email: "a@test.com", password: "Password123!" })
    ).rejects.toBeInstanceOf(ApiError);
  });

  it("keeps unexpected transport exceptions visible", async () => {
    const error = new RangeError("Unexpected failure");
    fetchRequest.mockRejectedValue(error);

    await expect(
      authClient.signIn.email({ email: "a@test.com", password: "Password123!" })
    ).rejects.toBe(error);
  });

  it("retains an offline sign-in draft and succeeds on retry without an unhandled rejection", async () => {
    fetchRequest
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValueOnce(
        Response.json({
          redirect: false,
          token: "token",
          user: { id: "a", name: "Ada", email: "a@test.com" },
        })
      );

    vi.spyOn(toast, "success").mockReturnValue("");
    vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    const client = new QueryClient();
    const rootRoute = createRootRoute({ component: SignInForm });

    const router = createRouter({
      history: createMemoryHistory({ initialEntries: ["/"] }),
      routeTree: rootRoute,
    });

    render(
      <QueryClientProvider client={client}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    );

    const user = userEvent.setup();

    await user.type(
      await screen.findByRole("textbox", { name: "Email" }),
      "a@test.com"
    );

    await user.type(
      screen.getByLabelText("Password", { exact: true }),
      "Password123!"
    );

    await user.click(screen.getByRole("button", { name: "Sign in" }));

    await expect(screen.findByRole("alert")).resolves.toHaveTextContent(
      "We can’t reach Roadvant. Check your connection and try again."
    );

    expect(navigate).not.toHaveBeenCalled();

    expect(screen.getByRole("textbox", { name: "Email" })).toHaveValue(
      "a@test.com"
    );

    expect(screen.getByLabelText("Password", { exact: true })).toHaveValue(
      "Password123!"
    );

    await user.click(screen.getByRole("button", { name: "Sign in" }));

    await waitFor(() =>
      expect(navigate).toHaveBeenCalledExactlyOnceWith({
        to: "/dashboard",
        reloadDocument: true,
        replace: true,
      })
    );

    expect(fetchRequest).toHaveBeenCalledTimes(2);

    client.clear();
  });

  it("sends a password that breaks the sign-up rules and shows the server's wrong-credentials answer", async () => {
    fetchRequest.mockResolvedValueOnce(
      Response.json(
        {
          code: "INVALID_EMAIL_OR_PASSWORD",
          message: "Invalid email or password",
        },
        { status: 401 }
      )
    );

    const client = new QueryClient();
    const rootRoute = createRootRoute({ component: SignInForm });

    const router = createRouter({
      history: createMemoryHistory({ initialEntries: ["/"] }),
      routeTree: rootRoute,
    });

    render(
      <QueryClientProvider client={client}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    );

    const user = userEvent.setup();

    await user.type(
      await screen.findByRole("textbox", { name: "Email" }),
      "a@test.com"
    );

    await user.type(
      screen.getByLabelText("Password", { exact: true }),
      "wrong"
    );

    await user.click(screen.getByRole("button", { name: "Sign in" }));

    await expect(screen.findByRole("alert")).resolves.toHaveTextContent(
      "Invalid email or password"
    );

    expect(fetchRequest).toHaveBeenCalledOnce();
    expect(navigate).not.toHaveBeenCalled();

    client.clear();
  });
});
