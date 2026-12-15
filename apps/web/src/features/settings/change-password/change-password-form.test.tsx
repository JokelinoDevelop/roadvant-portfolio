import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ChangePasswordForm } from "./change-password-form";

const { fetchRequest } = vi.hoisted(() => {
  const transport = vi.fn<typeof fetch>();
  // Better Auth captures fetch when its client is created.
  vi.stubGlobal("fetch", transport);

  return { fetchRequest: transport };
});

vi.mock(import("@tanstack/react-start/server"), async (importOriginal) => {
  const actual = await importOriginal();

  return {
    ...actual,
    getRequestHeader: vi
      .fn<typeof actual.getRequestHeader>()
      .mockReturnValue(""),
  };
});

const CURRENT = "Current1!";
const NEXT = "Brand-new-password2";

async function fillAndSubmit(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText("Current password"), CURRENT);
  await user.type(screen.getByLabelText("New password"), NEXT);
  await user.type(screen.getByLabelText("Confirm new password"), NEXT);
  await user.click(screen.getByRole("button", { name: "Change password" }));
}

/** The JSON body of the last request Better Auth sent. */
async function lastRequestBody() {
  const [input, init] = fetchRequest.mock.lastCall ?? [];
  const request = new Request(input ?? "http://localhost", init);

  return {
    url: request.url,
    body: await request.json(),
  };
}

describe("changing the password from settings", () => {
  beforeEach(() => {
    fetchRequest.mockReset();
    vi.stubGlobal("fetch", fetchRequest);
    vi.spyOn(toast, "error").mockReturnValue("");
    vi.spyOn(toast, "success").mockReturnValue("");

    render(
      <QueryClientProvider client={new QueryClient()}>
        <ChangePasswordForm />
      </QueryClientProvider>
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("puts a wrong current password on its field and keeps the draft", async () => {
    fetchRequest.mockResolvedValue(
      Response.json(
        { code: "INVALID_PASSWORD", message: "Invalid password" },
        { status: 400 }
      )
    );

    const user = userEvent.setup();
    await fillAndSubmit(user);

    await expect(
      screen.findByText("Your current password is incorrect.")
    ).resolves.toBeVisible();

    expect(toast.error).not.toHaveBeenCalled();
    expect(screen.getByLabelText("New password")).toHaveValue(NEXT);

    await expect(lastRequestBody()).resolves.toMatchObject({
      url: expect.stringContaining("/change-password"),
      body: {
        currentPassword: CURRENT,
        newPassword: NEXT,
        revokeOtherSessions: true,
      },
    });

    // Typing a new attempt clears the stale complaint.
    await user.type(screen.getByLabelText("Current password"), "x");

    expect(
      screen.queryByText("Your current password is incorrect.")
    ).not.toBeInTheDocument();
  });

  it("explains why an account without a password cannot change one", async () => {
    fetchRequest.mockResolvedValue(
      Response.json(
        {
          code: "CREDENTIAL_ACCOUNT_NOT_FOUND",
          message: "Credential account not found",
        },
        { status: 400 }
      )
    );

    await fillAndSubmit(userEvent.setup());

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledExactlyOnceWith(
        "Your account signs in with Google, so it has no password to change."
      )
    );
  });

  it("refuses a confirmation that does not match without asking the server", async () => {
    const user = userEvent.setup();

    await user.type(screen.getByLabelText("Current password"), CURRENT);
    await user.type(screen.getByLabelText("New password"), NEXT);

    await user.type(
      screen.getByLabelText("Confirm new password"),
      "Different3!"
    );

    await user.click(screen.getByRole("button", { name: "Change password" }));

    await expect(
      screen.findByText("Passwords don't match")
    ).resolves.toBeVisible();

    expect(fetchRequest).not.toHaveBeenCalled();
  });

  it("can keep other devices signed in, and clears the form once changed", async () => {
    fetchRequest.mockResolvedValue(Response.json({ token: null, user: {} }));
    const user = userEvent.setup();

    await user.click(
      screen.getByRole("switch", { name: "Sign out of all other devices" })
    );

    await fillAndSubmit(user);

    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledExactlyOnceWith("Password changed.")
    );

    await expect(lastRequestBody()).resolves.toMatchObject({
      body: { revokeOtherSessions: false },
    });

    expect(screen.getByLabelText("Current password")).toHaveValue("");
  });
});
