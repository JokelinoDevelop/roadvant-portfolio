import { ApiError, Users } from "@roadvant/api-client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Dialog } from "@/components/ui/dialog";

import type { User } from "../users.types";
import { EditUserForm } from "./edit-user-form";

const account: User = {
  id: "user",
  email: "ada@test.com",
  name: "Ada",
  role: "user",
  banExpires: null,
  banned: false,
  createdAt: "2026-10-29T00:00:00Z",
  updatedAt: "2026-10-29T00:00:00Z",
  emailVerified: true,
  banReason: null,
  lastActiveAt: null,
  organizations: [],
  image: null,
};

describe(EditUserForm, () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("retains a rejected edit and allows retry without announcing a save or leaking a rejection", async () => {
    vi.spyOn(Users, "updateUserById")
      .mockRejectedValueOnce(new ApiError("Unavailable", 503))
      .mockResolvedValueOnce({
        data: { ...account, name: "Grace", role: "user" },
        request: new Request("https://api.test"),
        response: new Response(),
      });

    vi.spyOn(toast, "error").mockReturnValue("");
    vi.spyOn(toast, "success").mockReturnValue("");
    const client = new QueryClient();
    const onSaved = vi.fn<() => void>();
    const user = userEvent.setup();

    render(
      <QueryClientProvider client={client}>
        <Dialog open>
          <EditUserForm user={account} onSaved={onSaved} />
        </Dialog>
      </QueryClientProvider>
    );

    await user.clear(screen.getByRole("textbox", { name: "Name" }));
    await user.type(screen.getByRole("textbox", { name: "Name" }), "Grace");
    await user.click(screen.getByRole("button", { name: "Update" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledOnce());
    expect(onSaved).not.toHaveBeenCalled();
    expect(screen.getByRole("textbox", { name: "Name" })).toHaveValue("Grace");
    await user.click(screen.getByRole("button", { name: "Update" }));
    await waitFor(() => expect(onSaved).toHaveBeenCalledOnce());
    client.clear();
  });
});
