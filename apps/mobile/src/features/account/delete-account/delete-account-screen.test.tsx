import { AccountDeletion } from "@roadvant/api-client";
import { onlineManager, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import type { PropsWithChildren } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createQueryClient } from "@/lib/tanstack-query/query-client";

import { DeleteAccountScreen } from "./delete-account-screen";

const native = vi.hoisted(() => ({
  signOut: vi.fn<() => Promise<{ error: null }>>(),
  prepareTrackingForSignOut: vi.fn<(accountId: string) => Promise<void>>(),
}));

// Use real web implementations of native controls; the screen stays real.
vi.mock(import("react-native"), () => vi.importActual("react-native-web"));

// oxlint-disable-next-line vitest/prefer-import-in-mock -- Native animation drivers are outside the workflow under test; labels render as plain text.
vi.mock("react-native-reanimated", async () => {
  const { Text } = await vi.importActual("react-native-web");

  return { default: { Text } };
});

// oxlint-disable-next-line vitest/prefer-import-in-mock -- Toasts are a native overlay outside the workflow.
vi.mock("react-native-toast-message", () => ({
  default: { show: vi.fn<() => void>() },
}));

// oxlint-disable-next-line vitest/prefer-import-in-mock -- Keychain storage is a native boundary.
vi.mock("expo-secure-store", () => ({
  getItem: vi.fn<() => string | null>(),
  setItemAsync: vi.fn<() => Promise<void>>(),
  deleteItemAsync: vi.fn<() => Promise<void>>(),
}));

// oxlint-disable-next-line vitest/prefer-import-in-mock -- The in-app browser is a native boundary.
vi.mock("expo-web-browser", () => ({
  openBrowserAsync: vi.fn<() => Promise<void>>(),
}));

// oxlint-disable-next-line vitest/prefer-import-in-mock -- Native location recording is outside the workflow; sign-out only asks it to stop.
vi.mock("@/features/driver/tracking/tracking-runtime", () => ({
  prepareTrackingForSignOut: native.prepareTrackingForSignOut,
}));

// oxlint-disable-next-line vitest/prefer-import-in-mock -- Better Auth is the external request boundary.
vi.mock("@/lib/auth-client", () => ({
  authClient: {
    $store: {
      atoms: {
        session: { get: () => ({ data: { user: { id: "driver-1" } } }) },
      },
    },
    signOut: native.signOut,
  },
}));

let queryClient: ReturnType<typeof createQueryClient>;

function Wrapper({ children }: PropsWithChildren) {
  return (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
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

describe(DeleteAccountScreen, () => {
  beforeEach(() => {
    queryClient = createQueryClient();
    onlineManager.setOnline(true);
    native.signOut.mockResolvedValue({ error: null });
  });

  afterEach(() => {
    cleanup();
    queryClient.clear();
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  it("shows what to resolve first and offers no way to delete", async () => {
    vi.spyOn(AccountDeletion, "preview").mockResolvedValue(
      sdkResponse({
        blockers: [{ kind: "delivery_in_progress", loadNumber: "L-42" }],
        releasableRequestCount: 0,
      })
    );

    render(<DeleteAccountScreen userId="driver-1" />, { wrapper: Wrapper });

    await expect(
      screen.findByText(/Delivery L-42 is in progress/u)
    ).resolves.toBeTruthy();

    expect(
      screen.queryByRole("button", { name: "Email me a code" })
    ).toBeNull();
  });

  it("deletes with the emailed code and signs out, stopping recording first", async () => {
    vi.spyOn(AccountDeletion, "preview").mockResolvedValue(
      sdkResponse({ blockers: [], releasableRequestCount: 0 })
    );

    vi.spyOn(AccountDeletion, "sendCode").mockResolvedValue(
      noContentResponse()
    );

    const deleteOwnAccount = vi
      .spyOn(AccountDeletion, "deleteOwnAccount")
      .mockResolvedValue(noContentResponse());

    render(<DeleteAccountScreen userId="driver-1" />, { wrapper: Wrapper });

    fireEvent.click(
      await screen.findByRole("button", { name: "Email me a code" })
    );

    fireEvent.change(await screen.findByLabelText("Code from the email"), {
      target: { value: "123456" },
    });

    fireEvent.click(screen.getByRole("button", { name: "Delete my account" }));

    await waitFor(() => {
      expect(native.signOut).toHaveBeenCalledOnce();
    });

    expect(deleteOwnAccount).toHaveBeenCalledWith(
      expect.objectContaining({ body: { code: "123456" } })
    );

    expect(native.prepareTrackingForSignOut).toHaveBeenCalledWith("driver-1");
  });
});
