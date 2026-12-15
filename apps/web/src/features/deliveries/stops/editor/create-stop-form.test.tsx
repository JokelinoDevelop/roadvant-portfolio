import { CustomerLocations, Customers, Stops } from "@roadvant/api-client";
import type { CustomerLocationResponseDtoOutput } from "@roadvant/api-client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { customerFixture } from "@/features/customers/test-utils/customer-fixture";
import { seedActiveOrganization } from "@/features/organizations/test-utils/active-organization";

import { createDeliveryFixture } from "../../shared/testing/delivery-fixture";
import { CreateStopForm } from "./create-stop-form";

function respond<T>(data: T) {
  return {
    data,
    request: new Request("http://localhost"),
    response: new Response(),
  };
}

const mainDc: CustomerLocationResponseDtoOutput = {
  id: "7a0c6d0a-6c1e-4a53-9f1e-0d6a2c5b7e11",
  customerId: "customer-1",
  name: "Main DC",
  street: "1 Dock Rd",
  city: "Atlanta",
  region: "GA",
  postalCode: "30301",
  country: "US",
  timeZone: "America/New_York",
  latitude: 33.75,
  longitude: -84.39,
  geocodeStatus: "resolved",
  receivingHours: null,
  dockNotes: null,
  defaultInstructions: "Check in at gate 2",
  arrivalArea: null,
  waitTimes: { pickup: null, dropoff: null },
  useCount: 0,
  archivedAt: null,
  createdAt: "2026-11-01T10:00:00.000Z",
  updatedAt: "2026-11-01T10:00:00.000Z",
};

const delivery = createDeliveryFixture({ currentRequest: null });

/** Renders the add-stop form against `locations`, the customer's saved ones. */
function renderCreateStopForm(locations: CustomerLocationResponseDtoOutput[]) {
  vi.spyOn(CustomerLocations, "list").mockResolvedValue(
    respond({ data: locations })
  );

  vi.spyOn(Customers, "get").mockResolvedValue(respond(customerFixture));

  const create = vi
    .spyOn(Stops, "createStop")
    .mockResolvedValue(respond(delivery));

  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  seedActiveOrganization(queryClient, { id: delivery.organizationId });

  render(
    <QueryClientProvider client={queryClient}>
      <CreateStopForm
        delivery={delivery}
        onCancel={vi.fn<() => void>()}
        onDirtyChange={vi.fn<(dirty: boolean) => void>()}
        onPendingChange={vi.fn<(pending: boolean) => void>()}
        onSuccess={vi.fn<() => void>()}
      />
    </QueryClientProvider>
  );

  return { create, queryClient, user: userEvent.setup() };
}

async function pickMainDc(user: ReturnType<typeof userEvent.setup>) {
  await user.click(
    await screen.findByRole("combobox", { name: "Customer location" })
  );

  await user.click(await screen.findByRole("option", { name: /Main DC/u }));
}

const mainDcStop = {
  type: "pickup",
  customerLocationId: mainDc.id,
  locationName: "Main DC",
  street: "1 Dock Rd",
  city: "Atlanta",
  region: "GA",
  postalCode: "30301",
  country: "US",
  timeZone: "America/New_York",
  instructions: "Check in at gate 2",
  appointmentStart: null,
  appointmentEnd: null,
};

describe("adding a stop from a customer location", () => {
  afterEach(() => vi.restoreAllMocks());

  it("collapses a picked location to its card and saves the reference with the stop's own copy", async () => {
    const { create, queryClient, user } = renderCreateStopForm([mainDc]);

    await pickMainDc(user);

    const card = screen.getByRole("region", {
      name: "Picked customer location",
    });

    expect(card).toHaveTextContent("1 Dock Rd, Atlanta, GA 30301, US");

    expect(
      screen.queryByRole("textbox", { name: "Street address" })
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Add stop" }));

    await waitFor(() =>
      expect(create).toHaveBeenCalledWith({
        headers: { "Idempotency-Key": expect.any(String) },
        path: { id: delivery.id },
        body: mainDcStop,
        throwOnError: true,
      })
    );

    expect(CustomerLocations.list).toHaveBeenCalledWith(
      expect.objectContaining({ path: { customerId: delivery.customer.id } })
    );

    queryClient.clear();
  });

  it("edits only the stop's copy of a picked location and keeps the reference", async () => {
    const { create, queryClient, user } = renderCreateStopForm([mainDc]);
    const updateLocation = vi.spyOn(CustomerLocations, "update");

    await pickMainDc(user);
    await user.click(screen.getByRole("button", { name: "Edit" }));

    const street = screen.getByRole("textbox", { name: "Street address" });
    await user.clear(street);
    await user.type(street, "2 Dock Rd");
    await user.click(screen.getByRole("button", { name: "Add stop" }));

    await waitFor(() =>
      expect(create).toHaveBeenCalledWith({
        headers: { "Idempotency-Key": expect.any(String) },
        path: { id: delivery.id },
        body: { ...mainDcStop, street: "2 Dock Rd" },
        throwOnError: true,
      })
    );

    expect(updateLocation).not.toHaveBeenCalled();

    queryClient.clear();
  });

  it("saves a complete typed address to the customer's locations and links the stop to it", async () => {
    const { create, queryClient, user } = renderCreateStopForm([]);

    const saved = {
      ...mainDc,
      id: "0b8e7c55-3b7f-4c5e-9d4f-6a2f1c9e3d21",
      name: "Lakeshore Receiving",
      street: "9 Shore Dr",
      city: "Chicago",
      region: null,
      postalCode: null,
      country: "US",
      timeZone: "America/Chicago",
      defaultInstructions: null,
    };

    const createLocation = vi
      .spyOn(CustomerLocations, "create")
      .mockResolvedValue(respond(saved));

    await user.type(
      screen.getByRole("textbox", { name: "Place name" }),
      "Lakeshore Receiving"
    );

    await user.type(
      screen.getByRole("textbox", { name: "Street address" }),
      "9 Shore Dr"
    );

    await user.type(screen.getByRole("textbox", { name: "City" }), "Chicago");
    await user.type(screen.getByRole("textbox", { name: "Country" }), "US");

    await user.click(
      await screen.findByRole("button", {
        name: "Save as a location for Acme Logistics",
      })
    );

    await waitFor(() =>
      expect(createLocation).toHaveBeenCalledWith({
        headers: { "Idempotency-Key": expect.any(String) },
        path: { customerId: delivery.customer.id },
        body: expect.objectContaining({
          name: "Lakeshore Receiving",
          street: "9 Shore Dr",
          city: "Chicago",
          country: "US",
        }),
        throwOnError: true,
      })
    );

    await screen.findByRole("region", { name: "Picked customer location" });
    await user.click(screen.getByRole("button", { name: "Add stop" }));

    await waitFor(() =>
      expect(create).toHaveBeenCalledWith(
        expect.objectContaining({
          body: expect.objectContaining({
            customerLocationId: saved.id,
            locationName: "Lakeshore Receiving",
            street: "9 Shore Dr",
          }),
        })
      )
    );

    queryClient.clear();
  });

  it("does not offer to save a picked location's address again after switching to a typed address", async () => {
    const { queryClient, user } = renderCreateStopForm([mainDc]);

    await pickMainDc(user);
    await user.click(screen.getByRole("button", { name: "Change" }));

    await user.type(
      screen.getByRole("combobox", { name: "Customer location" }),
      "type"
    );

    await user.click(
      await screen.findByRole("option", { name: "Type an address" })
    );

    expect(screen.getByRole("textbox", { name: "Street address" })).toHaveValue(
      "1 Dock Rd"
    );

    expect(
      screen.queryByRole("button", { name: /Save as a location/u })
    ).not.toBeInTheDocument();

    await user.type(
      screen.getByRole("textbox", { name: "Street address" }),
      " Unit 2"
    );

    await expect(
      screen.findByRole("button", { name: /Save as a location/u })
    ).resolves.toBeEnabled();

    queryClient.clear();
  });
});
