import { Users } from "@roadvant/api-client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, beforeEach, expect, it, vi } from "vitest";

import { useAppForm } from "@/components/form/hooks";

import { OrganizationOwnerField } from "./organization-owner-field";

function OwnerForm() {
  const form = useAppForm({ defaultValues: { owner: "selected" } });

  return (
    <form.AppField
      name="owner"
      children={() => (
        <OrganizationOwnerField
          defaultOwner={{
            id: "selected",
            name: "Selected owner",
            email: "owner@test.com",
          }}
        />
      )}
    />
  );
}

describe("organization-owner-field", () => {
  beforeEach(() => {
    // Browser observer stub has no state to read.
    // oxlint-disable eslint/class-methods-use-this
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      }
    );
    // oxlint-enable eslint/class-methods-use-this

    Object.defineProperty(Element.prototype, "scrollIntoView", {
      configurable: true,
      value: () => {},
    });

    vi.spyOn(Element.prototype, "scrollIntoView");
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("shows an initial lookup failure with retry and keeps the selected owner metadata", async () => {
    vi.spyOn(Users, "findAll")
      .mockRejectedValueOnce(new Error("Disconnected"))
      .mockResolvedValueOnce({
        data: {
          data: [
            {
              id: "new",
              name: "New owner",
              email: "new@test.com",
              image: null,
              role: "user",
              banned: false,
              banExpires: null,
              emailVerified: true,
              banReason: null,
              lastActiveAt: null,
              organizations: [],
              createdAt: "2026-10-29T00:00:00Z",
              updatedAt: "2026-10-29T00:00:00Z",
            },
          ],
          meta: { page: 1, pageCount: 1, pageSize: 4, total: 1 },
        },
        request: new Request("https://api.test"),
        response: new Response(),
      });

    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={client}>
        <OwnerForm />
      </QueryClientProvider>
    );

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /Selected owner/u }));
    await screen.findByRole("alert");
    expect(screen.queryByText("No users found.")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Retry user search" }));
    await screen.findByText("New owner");

    expect(
      screen.getByRole("button", { name: /Selected owner/u })
    ).toBeInTheDocument();

    vi.mocked(Users.findAll).mockRejectedValueOnce(new Error("Disconnected"));
    await client.invalidateQueries();

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent("refresh")
    );

    expect(screen.getByText("New owner")).toBeInTheDocument();
    client.clear();
  });
});
