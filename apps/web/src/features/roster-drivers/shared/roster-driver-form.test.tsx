import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";

import type {
  RosterDriverFieldsPayload,
  RosterDriverFieldsValues,
} from "./roster-driver-fields-schema";
import { RosterDriverForm } from "./roster-driver-form";

const saved: RosterDriverFieldsValues = {
  name: "Maya Patel",
  email: "maya@fleet.test",
  phone: "+1 214 555 0131",
  truckNumber: "T-112",
  trailerNumber: "53-4410",
  notes: "",
  homeStreet: "",
  homeCity: "Dayton",
  homeRegion: "OH",
  homePostalCode: "",
  homeCountry: "US",
};

describe("editing one part of a driver", () => {
  it("shows only that part's fields and saves the rest as it was", async () => {
    const user = userEvent.setup();

    const onSubmit = vi
      .fn<(values: RosterDriverFieldsPayload) => Promise<void>>()
      .mockResolvedValue();

    render(
      <Dialog open>
        <DialogContent>
          <DialogTitle>Edit notes</DialogTitle>
          <RosterDriverForm
            defaultValues={saved}
            onSubmit={onSubmit}
            organizationId="organization-1"
            pending={false}
            section="notes"
            submitLabel="Save"
          />
        </DialogContent>
      </Dialog>
    );

    expect(screen.queryByLabelText("Driver name")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Truck number")).not.toBeInTheDocument();

    await user.type(screen.getByLabelText("Notes"), "Prefers mornings");
    await user.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledExactlyOnceWith({
        name: "Maya Patel",
        email: "maya@fleet.test",
        phone: "+1 214 555 0131",
        truckNumber: "T-112",
        trailerNumber: "53-4410",
        notes: "Prefers mornings",
        homeBase: {
          street: "",
          city: "Dayton",
          region: "OH",
          postalCode: "",
          country: "US",
        },
      })
    );
  });

  it("saves a home base only with its city and region", async () => {
    const user = userEvent.setup();

    const onSubmit = vi
      .fn<(values: RosterDriverFieldsPayload) => Promise<void>>()
      .mockResolvedValue();

    // The home base has an address search, which reads through the cache.
    render(
      <QueryClientProvider client={new QueryClient()}>
        <Dialog open>
          <DialogContent>
            <DialogTitle>Edit home base</DialogTitle>
            <RosterDriverForm
              defaultValues={{ ...saved, homeCity: "", homeRegion: "" }}
              onSubmit={onSubmit}
              organizationId="organization-1"
              pending={false}
              section="homeBase"
              submitLabel="Save"
            />
          </DialogContent>
        </Dialog>
      </QueryClientProvider>
    );

    await user.type(screen.getByLabelText("City"), "Columbus");
    await user.click(screen.getByRole("button", { name: "Save" }));

    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByText("Enter the state or region")).toBeInTheDocument();

    await user.type(screen.getByLabelText("State or region"), "OH");
    await user.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
          homeBase: {
            street: "",
            city: "Columbus",
            region: "OH",
            postalCode: "",
            country: "US",
          },
        })
      )
    );
  });
});
