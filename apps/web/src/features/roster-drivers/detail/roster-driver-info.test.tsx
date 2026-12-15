import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { seedActiveOrganization } from "@/features/organizations/test-utils/active-organization";

import type { RosterDriver } from "../roster-drivers.types";
import { RosterDriverInfo } from "./roster-driver-info";

const driver: RosterDriver = {
  id: "driver-1",
  organizationId: "org",
  name: "Maya Patel",
  email: "maya@fleet.test",
  phone: null,
  truckNumber: "T-112",
  trailerNumber: null,
  notes: "Prefers mornings",
  offDutyUntil: null,
  hasJoined: true,
  homeBase: null,
  archivedAt: null,
  availability: { status: "free", delivery: null, lastLocationAt: null },
  createdBy: "user",
  createdAt: "2026-11-01T00:00:00Z",
  updatedAt: "2026-11-01T00:00:00Z",
};

describe("editing one part of a driver from their page", () => {
  it("keeps the same dialog when the saved driver arrives", async () => {
    const user = userEvent.setup();
    const client = new QueryClient();

    seedActiveOrganization(client, { id: "org", role: "owner" });

    function Page({ current }: { current: RosterDriver }) {
      return (
        <QueryClientProvider client={client}>
          <RosterDriverInfo driver={current} organizationId="org" />
        </QueryClientProvider>
      );
    }

    const { rerender } = render(<Page current={driver} />);

    // Equipment, contact, home base, notes: the last Edit is the notes'.
    const notesEdit = screen.getAllByRole("button", { name: "Edit" }).at(-1);

    if (!notesEdit) {
      throw new Error("The notes section has no Edit.");
    }

    await user.click(notesEdit);

    const dialog = await screen.findByRole("dialog", { name: "Edit notes" });

    // The save writes the driver into the cache before the dialog closes; a
    // dialog remounted here replays its entrance, which reads as a flash.
    rerender(
      <Page
        current={{
          ...driver,
          notes: "Prefers nights",
          updatedAt: "2026-11-02T00:00:00Z",
        }}
      />
    );

    expect(screen.getByRole("dialog", { name: "Edit notes" })).toBe(dialog);
  });
});
