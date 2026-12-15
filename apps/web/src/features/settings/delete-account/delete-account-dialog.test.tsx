import { AccountDeletion, ApiError } from "@roadvant/api-client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DeleteAccountDialog } from "./delete-account-dialog";

const { navigate } = vi.hoisted(() => ({
  navigate: vi.fn<() => Promise<void>>(),
}));

vi.mock(import("@tanstack/react-router"), async (importOriginal) => ({
  ...(await importOriginal()),
  useNavigate: () => navigate,
}));

function sdkResponse<TData>(data: TData) {
  return {
    data,
    request: new Request("http://localhost"),
    response: new Response(),
  };
}

/** An SDK reply to a 204 No Content endpoint. */
function noContentResponse() {
  return {
    data: undefined,
    request: new Request("http://localhost"),
    response: new Response(null, { status: 204 }),
  };
}

function renderDialog() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  render(
    <QueryClientProvider client={queryClient}>
      <DeleteAccountDialog onOpenChange={vi.fn<() => void>()} open />
    </QueryClientProvider>
  );
}

describe(DeleteAccountDialog, () => {
  beforeEach(() => {
    vi.spyOn(toast, "success").mockReturnValue("");
    vi.spyOn(toast, "error").mockReturnValue("");
  });

  afterEach(() => {
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  it("shows what must be resolved first and offers no way to delete", async () => {
    vi.spyOn(AccountDeletion, "preview").mockResolvedValue(
      sdkResponse({
        blockers: [
          { kind: "organization_owner", organizationName: "Northstar Freight" },
        ],
        releasableRequestCount: 0,
      })
    );

    renderDialog();

    await expect(
      screen.findByText(/You own Northstar Freight/u)
    ).resolves.toBeInTheDocument();

    expect(
      screen.queryByRole("button", { name: "Delete my account" })
    ).not.toBeInTheDocument();
  });

  it("emails a code, deletes with it and leaves for sign-in", async () => {
    vi.spyOn(AccountDeletion, "preview").mockResolvedValue(
      sdkResponse({ blockers: [], releasableRequestCount: 1 })
    );

    const sendCode = vi
      .spyOn(AccountDeletion, "sendCode")
      .mockResolvedValue(noContentResponse());

    const deleteOwnAccount = vi
      .spyOn(AccountDeletion, "deleteOwnAccount")
      .mockResolvedValue(noContentResponse());

    const user = userEvent.setup();

    renderDialog();

    await expect(
      screen.findByText(/open load request will be declined/u)
    ).resolves.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Email me a code" }));
    expect(sendCode).toHaveBeenCalledOnce();

    await user.type(screen.getByLabelText("Code from the email"), "123456");
    await user.click(screen.getByRole("button", { name: "Delete my account" }));

    await waitFor(() => {
      expect(navigate).toHaveBeenCalledWith(
        expect.objectContaining({
          reloadDocument: true,
          search: { accountDeleted: true },
          to: "/",
        })
      );
    });

    expect(deleteOwnAccount).toHaveBeenCalledWith(
      expect.objectContaining({ body: { code: "123456" } })
    );
  });

  it("keeps the dialog open when the code is wrong", async () => {
    vi.spyOn(AccountDeletion, "preview").mockResolvedValue(
      sdkResponse({ blockers: [], releasableRequestCount: 0 })
    );

    vi.spyOn(AccountDeletion, "deleteOwnAccount").mockRejectedValue(
      new ApiError("That code is wrong or has expired. Ask for a new one.", 400)
    );

    const user = userEvent.setup();

    renderDialog();

    await user.type(
      await screen.findByLabelText("Code from the email"),
      "000000"
    );

    await user.click(screen.getByRole("button", { name: "Delete my account" }));

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith(
        "That code is wrong or has expired. Ask for a new one."
      );
    });

    expect(navigate).not.toHaveBeenCalled();
  });
});
