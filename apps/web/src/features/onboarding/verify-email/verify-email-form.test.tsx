import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { VerifyEmailForm } from "./verify-email-form";

const EMAIL = "founder@roadvant.test";
const SEND_PATH = "/api/auth/email-otp/send-verification-otp";
const VERIFY_PATH = "/api/auth/email-otp/verify-email";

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

/** Answers each auth path from `responses` and records what was sent. */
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

function sentResponse() {
  return Response.json({ success: true });
}

function verifiedResponse() {
  return Response.json({ status: true, token: null, user: { email: EMAIL } });
}

function otpFailure(code: string, message: string) {
  return () => Response.json({ code, message }, { status: 400 });
}

function renderForm() {
  const queryClient = new QueryClient();

  const rootRoute = createRootRoute({
    component: () => <VerifyEmailForm email={EMAIL} />,
  });

  const router = createRouter({
    history: createMemoryHistory({ initialEntries: ["/"] }),
    routeTree: rootRoute,
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  );
}

/** Types a code; the form submits itself on the sixth digit. */
async function enterCode(
  user: ReturnType<typeof userEvent.setup>,
  code: string
) {
  await user.type(
    await screen.findByRole("textbox", { name: "Verification code" }),
    code
  );
}

describe(VerifyEmailForm, () => {
  beforeEach(() => {
    fetchRequest.mockReset();
    vi.stubGlobal("fetch", fetchRequest);
    vi.spyOn(toast, "error").mockReturnValue("");
    vi.spyOn(toast, "success").mockReturnValue("");
    vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    sessionStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.clearAllMocks();
  });

  it("emails a code on arrival, verifies it on the sixth digit and reopens the welcome screen", async () => {
    const requests = respondWith({
      [SEND_PATH]: sentResponse,
      [VERIFY_PATH]: verifiedResponse,
    });

    const user = userEvent.setup();

    renderForm();
    await enterCode(user, "123 456");

    await waitFor(() =>
      expect(navigate).toHaveBeenCalledExactlyOnceWith({
        reloadDocument: true,
        replace: true,
        to: "/welcome",
      })
    );

    expect(requests).toStrictEqual([
      { body: { email: EMAIL, type: "email-verification" }, path: SEND_PATH },
      { body: { email: EMAIL, otp: "123456" }, path: VERIFY_PATH },
    ]);
  });

  it("does not email a second code when the page is opened again while the first still works", async () => {
    const requests = respondWith({ [SEND_PATH]: sentResponse });

    const firstVisit = renderForm();

    await waitFor(() => expect(requests).toHaveLength(1));

    firstVisit.unmount();
    renderForm();

    await screen.findByRole("textbox", { name: "Verification code" });

    expect(requests).toHaveLength(1);
  });

  it.each([
    [
      "INVALID_OTP",
      "Invalid OTP",
      "That code isn’t right. Check the latest email and try again.",
    ],
    [
      "OTP_EXPIRED",
      "OTP expired",
      "That code has expired. Send a new code and enter it here.",
    ],
  ])(
    "explains a %s failure and empties the boxes for another code",
    async (code, message, explanation) => {
      const verify = vi
        .fn<() => Response>()
        .mockImplementationOnce(otpFailure(code, message))
        .mockImplementationOnce(verifiedResponse);

      const requests = respondWith({
        [SEND_PATH]: sentResponse,
        [VERIFY_PATH]: verify,
      });

      const user = userEvent.setup();

      renderForm();
      await enterCode(user, "111111");

      await expect(screen.findByRole("alert")).resolves.toHaveTextContent(
        explanation
      );

      expect(navigate).not.toHaveBeenCalled();
      expect(toast.error).not.toHaveBeenCalled();

      await waitFor(() =>
        expect(
          screen.getByRole("textbox", { name: "Verification code" })
        ).toHaveValue("")
      );

      await enterCode(user, "222222");

      await waitFor(() => expect(navigate).toHaveBeenCalledOnce());

      expect(
        requests
          .filter(({ path }) => path === VERIFY_PATH)
          .map(({ body }) => body)
      ).toStrictEqual([
        { email: EMAIL, otp: "111111" },
        { email: EMAIL, otp: "222222" },
      ]);
    }
  );

  it("waits for the cooldown before sending another code", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });

    const requests = respondWith({ [SEND_PATH]: sentResponse });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });

    renderForm();

    await expect(
      screen.findByRole("button", { name: /^Resend code in \d+s$/u })
    ).resolves.toBeDisabled();

    act(() => {
      vi.advanceTimersByTime(60_000);
    });

    await user.click(
      await screen.findByRole("button", { name: "Resend code" })
    );

    await waitFor(() => expect(requests).toHaveLength(2));
  });
});
