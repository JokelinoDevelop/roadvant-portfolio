import { QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import type { PropsWithChildren } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { authClient } from "@/lib/auth-client";
import { createQueryClient } from "@/lib/tanstack-query/query-client";

import { ForgotPasswordForm } from "./forgot-password-form";

type AuthClient = typeof authClient;

const auth = vi.hoisted(() => ({
  requestCode: vi.fn<AuthClient["emailOtp"]["requestPasswordReset"]>(),
  resetPassword: vi.fn<AuthClient["emailOtp"]["resetPassword"]>(),
}));

// Use real web implementations of native controls; app fields and forms remain real.
vi.mock(import("react-native"), () => vi.importActual("react-native-web"));

// oxlint-disable-next-line vitest/prefer-import-in-mock -- The native icon renderer is outside the workflow under test.
vi.mock("lucide-react-native", () => ({ Eye: () => null, EyeOff: () => null }));

// oxlint-disable-next-line vitest/prefer-import-in-mock -- Native animation drivers are outside the workflow under test; labels render as plain text.
vi.mock("react-native-reanimated", async () => {
  const { Text } = await vi.importActual("react-native-web");

  return { default: { Text } };
});

// oxlint-disable-next-line vitest/prefer-import-in-mock -- Navigation is outside the reset form's request/state boundary.
vi.mock("expo-router", () => ({
  Link: ({ children }: PropsWithChildren) => children,
}));

// oxlint-disable-next-line vitest/prefer-import-in-mock -- Better Auth is the external request boundary.
vi.mock("@/lib/auth-client", () => ({
  authClient: {
    emailOtp: {
      requestPasswordReset: auth.requestCode,
      resetPassword: auth.resetPassword,
    },
  },
}));

let queryClient: ReturnType<typeof createQueryClient>;

function Wrapper({ children }: PropsWithChildren) {
  return (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}

async function requestCode(email: string) {
  fireEvent.change(screen.getByLabelText("Email"), {
    target: { value: email },
  });

  fireEvent.click(screen.getByRole("button", { name: "Send reset code" }));
  await screen.findByLabelText("Verification code");
}

function enterResetDetails() {
  fireEvent.change(screen.getByLabelText("Verification code"), {
    target: { value: "123456" },
  });

  for (const label of ["New password", "Confirm password"]) {
    fireEvent.change(screen.getByLabelText(label), {
      target: { value: "StrongPassword1!" },
    });
  }
}

describe("password reset workflow", () => {
  beforeEach(() => {
    queryClient = createQueryClient();

    auth.requestCode
      .mockReset()
      .mockResolvedValue({ data: { success: true }, error: null });

    auth.resetPassword
      .mockReset()
      .mockResolvedValue({ data: { status: true }, error: null });
  });

  afterEach(() => {
    cleanup();
    queryClient.clear();
  });

  it("retains failed reset input and retries explicitly with the selected email", async () => {
    auth.resetPassword.mockResolvedValueOnce({
      data: null,
      error: {
        status: 400,
        statusText: "Bad Request",
        message: "Invalid reset code",
      },
    });

    render(<ForgotPasswordForm />, { wrapper: Wrapper });
    await requestCode("driver@example.com");
    enterResetDetails();

    fireEvent.click(screen.getByRole("button", { name: "Reset password" }));
    await screen.findByRole("alert");
    expect(screen.getByDisplayValue("123456")).toBeDefined();
    expect(screen.getAllByDisplayValue("StrongPassword1!")).toHaveLength(2);

    expect(auth.resetPassword).toHaveBeenCalledExactlyOnceWith({
      email: "driver@example.com",
      otp: "123456",
      password: "StrongPassword1!",
    });

    fireEvent.click(screen.getByRole("button", { name: "Reset password" }));
    await screen.findByText("Password updated");
    expect(auth.resetPassword).toHaveBeenCalledTimes(2);
  });

  it("uses the newly selected email after returning to the email step", async () => {
    render(<ForgotPasswordForm />, { wrapper: Wrapper });
    await requestCode("first@example.com");
    enterResetDetails();

    fireEvent.click(
      screen.getByRole("button", { name: "Use a different email" })
    );

    expect(screen.getByDisplayValue("first@example.com")).toBeDefined();

    await requestCode("second@example.com");
    fireEvent.click(screen.getByRole("button", { name: "Reset password" }));
    await screen.findByText("Password updated");

    expect(auth.requestCode).toHaveBeenLastCalledWith({
      email: "second@example.com",
    });

    expect(auth.resetPassword).toHaveBeenCalledExactlyOnceWith({
      email: "second@example.com",
      otp: "123456",
      password: "StrongPassword1!",
    });
  });

  it("prevents duplicate requests from buttons and keyboard while either step is submitting", async () => {
    const codeResponse =
      Promise.withResolvers<Awaited<ReturnType<typeof auth.requestCode>>>();

    const resetResponse =
      Promise.withResolvers<Awaited<ReturnType<typeof auth.resetPassword>>>();

    auth.requestCode.mockReturnValueOnce(codeResponse.promise);
    auth.resetPassword.mockReturnValueOnce(resetResponse.promise);
    render(<ForgotPasswordForm />, { wrapper: Wrapper });

    const emailInput = screen.getByLabelText("Email");
    fireEvent.change(emailInput, { target: { value: "driver@example.com" } });
    fireEvent.click(screen.getByRole("button", { name: "Send reset code" }));
    await waitFor(() => expect(auth.requestCode).toHaveBeenCalledOnce());

    await act(() => {
      fireEvent.keyDown(emailInput, { key: "Enter", code: "Enter" });
      fireEvent.click(screen.getByRole("button", { name: "Sending..." }));
    });

    expect(auth.requestCode).toHaveBeenCalledOnce();

    await act(() => {
      codeResponse.resolve({ data: { success: true }, error: null });
    });

    await screen.findByLabelText("Verification code");
    enterResetDetails();
    fireEvent.click(screen.getByRole("button", { name: "Reset password" }));
    await waitFor(() => expect(auth.resetPassword).toHaveBeenCalledOnce());

    await act(() => {
      fireEvent.keyDown(screen.getByLabelText("Confirm password"), {
        key: "Enter",
        code: "Enter",
      });

      fireEvent.click(screen.getByRole("button", { name: "Resetting..." }));
    });

    expect(auth.resetPassword).toHaveBeenCalledOnce();

    await act(() => {
      resetResponse.resolve({ data: { status: true }, error: null });
    });

    await screen.findByText("Password updated");
  });
});
