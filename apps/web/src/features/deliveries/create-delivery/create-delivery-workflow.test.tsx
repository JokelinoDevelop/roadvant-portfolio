import {
  ApiError,
  CustomerLocations,
  Customers,
  Deliveries,
  DeliveryPlanning,
} from "@roadvant/api-client";
import type { CustomerLocationResponseDtoOutput } from "@roadvant/api-client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { seedActiveOrganization } from "@/features/organizations/test-utils/active-organization";

import {
  asListItem,
  customerFixture,
  sdkResult,
} from "../../customers/test-utils/customer-fixture";
import { createDeliveryFixture } from "../shared/testing/delivery-fixture";
import { CreateDeliveryDialog } from "./create-delivery-dialog";

const { navigate } = vi.hoisted(() => ({
  navigate: vi.fn<() => Promise<void>>(),
}));

vi.mock(import("@tanstack/react-router"), async (importOriginal) => ({
  ...(await importOriginal()),
  useNavigate: () => navigate,
}));

function location(
  id: string,
  name: string,
  city: string,
  timeZone: string,
  latitude: number,
  longitude: number
): CustomerLocationResponseDtoOutput {
  return {
    id,
    customerId: customerFixture.id,
    name,
    street: "1 Dock Road",
    city,
    region: null,
    postalCode: null,
    country: "United States",
    timeZone,
    latitude,
    longitude,
    geocodeStatus: "resolved",
    receivingHours: null,
    dockNotes: null,
    defaultInstructions: `Check in at ${city} gate 2`,
    arrivalArea: null,
    waitTimes: { pickup: null, dropoff: null },
    useCount: 0,
    archivedAt: null,
    createdAt: "2026-10-07T10:00:00.000Z",
    updatedAt: "2026-10-07T10:00:00.000Z",
  };
}

const atlanta = location(
  "7a0c6d0a-6c1e-4a53-9f1e-0d6a2c5b7e11",
  "Peachtree Packaging",
  "Atlanta",
  "America/New_York",
  33.75,
  -84.39
);

const joliet = location(
  "8b1d7e1b-7d2f-4b64-8a2f-1e7b3d6c8f22",
  "Lakeshore Paper",
  "Joliet",
  "America/Chicago",
  41.52,
  -88.08
);

/** Lists load asynchronously; the suite runs in parallel, so allow for a busy machine. */
const LIST_TIMEOUT = { timeout: 4000 };

type User = ReturnType<typeof userEvent.setup>;
type StopName = "Pickup" | "Drop-off";

async function pickCustomer(user: User) {
  await user.click(screen.getByRole("combobox", { name: "Customer" }));

  await user.click(
    await screen.findByRole("option", { name: /Acme Logistics/u }, LIST_TIMEOUT)
  );
}

/** Picks a saved place, tomorrow, and a 7 to 9 AM window for the stop. */
async function planStop(user: User, stopName: StopName, placeName: string) {
  const stop = within(screen.getByRole("group", { name: stopName }));

  await user.click(stop.getByRole("combobox", { name: "Place" }));

  await user.click(
    await screen.findByRole("option", { name: new RegExp(placeName, "u") })
  );

  await user.click(stop.getByRole("button", { name: /Tomorrow/u }));

  fireEvent.change(stop.getByLabelText(`${stopName} window from`), {
    target: { value: "07:00" },
  });

  fireEvent.change(stop.getByLabelText(`${stopName} window to`), {
    target: { value: "09:00" },
  });
}

async function fillEssentials(user: User) {
  await pickCustomer(user);
  await planStop(user, "Pickup", atlanta.name);
  await planStop(user, "Drop-off", joliet.name);
}

function renderDialog() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  seedActiveOrganization(client, { id: "organization-1" });
  const onOpenChange = vi.fn<(open: boolean) => void>();

  render(
    <QueryClientProvider client={client}>
      <CreateDeliveryDialog
        onOpenChange={onOpenChange}
        open
        organizationId="organization-1"
      />
    </QueryClientProvider>
  );

  return { onOpenChange };
}

describe("new load dialog", () => {
  beforeEach(() => {
    vi.spyOn(Customers, "list").mockResolvedValue(
      sdkResult({
        data: [asListItem(customerFixture)],
        meta: { page: 1, pageSize: 20, total: 1, pageCount: 1 },
      })
    );

    vi.spyOn(CustomerLocations, "list").mockResolvedValue(
      sdkResult({ data: [atlanta, joliet] })
    );

    vi.spyOn(DeliveryPlanning, "nextLoadNumber").mockResolvedValue(
      sdkResult({ loadNumber: "CRF-10534" })
    );

    vi.spyOn(DeliveryPlanning, "recentCustomers").mockResolvedValue(
      sdkResult({ data: [] })
    );

    vi.spyOn(DeliveryPlanning, "estimateRoute").mockResolvedValue(
      sdkResult({
        source: "estimated",
        legs: [{ distanceMeters: 1_150_000, durationSeconds: 13 * 3600 }],
      })
    );

    vi.spyOn(DeliveryPlanning, "searchAddresses").mockResolvedValue(
      sdkResult({ status: "disabled", results: [] })
    );

    vi.spyOn(Deliveries, "create").mockResolvedValue(
      sdkResult(
        createDeliveryFixture({ id: "delivery-new", loadNumber: "CRF-10534" })
      )
    );

    vi.spyOn(toast, "error").mockReturnValue("");
    vi.spyOn(toast, "success").mockReturnValue("");
  });

  afterEach(() => {
    vi.restoreAllMocks();
    navigate.mockReset();
  });

  it("creates a load from the customer, pickup and drop-off, then opens its page", async () => {
    // The same customer is in both lists and must be selectable only once.
    vi.mocked(DeliveryPlanning.recentCustomers).mockResolvedValue(
      sdkResult({
        data: [
          {
            id: customerFixture.id,
            name: customerFixture.name,
            lastLoadAt: "2026-12-01T10:00:00Z",
          },
        ],
      })
    );

    const user = userEvent.setup();
    const { onOpenChange } = renderDialog();

    await fillEssentials(user);
    await user.click(screen.getByRole("button", { name: "Create load" }));

    await waitFor(() =>
      expect(Deliveries.create).toHaveBeenCalledWith(
        expect.objectContaining({
          body: expect.objectContaining({
            loadNumber: "CRF-10534",
            customerId: customerFixture.id,
            rosterDriverId: null,
            carrierId: null,
            stops: [
              expect.objectContaining({
                type: "pickup",
                customerLocationId: atlanta.id,
                timeZone: "America/New_York",
              }),
              expect.objectContaining({
                type: "dropoff",
                customerLocationId: joliet.id,
                timeZone: "America/Chicago",
              }),
            ],
          }),
          headers: { "Idempotency-Key": expect.any(String) },
        })
      )
    );

    await waitFor(() =>
      expect(navigate).toHaveBeenCalledWith({
        params: { id: "delivery-new" },
        search: {},
        to: "/deliveries/$id",
      })
    );

    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(toast.success).toHaveBeenCalledWith("Load CRF-10534 created");
  });

  it("says what is missing and creates nothing when the essentials are empty", async () => {
    const user = userEvent.setup();
    renderDialog();

    await user.click(screen.getByRole("button", { name: "Create load" }));

    await expect(
      screen.findByText("Choose a customer")
    ).resolves.toBeInTheDocument();

    expect(screen.getByText("Choose where it picks up")).toBeInTheDocument();
    expect(screen.getByText("Choose where it delivers")).toBeInTheDocument();
    expect(screen.getAllByText("Pick a day")).toHaveLength(2);
    expect(Deliveries.create).not.toHaveBeenCalled();
  });

  it("keeps the dialog and what was entered when the create fails", async () => {
    vi.spyOn(Deliveries, "create").mockRejectedValue(
      new ApiError("The customer is archived", 409)
    );

    const user = userEvent.setup();
    const { onOpenChange } = renderDialog();

    await fillEssentials(user);
    await user.click(screen.getByRole("button", { name: "Create load" }));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("The customer is archived")
    );

    expect(onOpenChange).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();

    expect(screen.getByRole("combobox", { name: "Customer" })).toHaveValue(
      "Acme Logistics"
    );

    expect(screen.getByLabelText("Pickup window from")).toHaveValue("07:00");
  });

  it("takes the next free number when someone else used the suggested one meanwhile", async () => {
    vi.spyOn(DeliveryPlanning, "nextLoadNumber")
      .mockResolvedValueOnce(sdkResult({ loadNumber: "CRF-10534" }))
      .mockResolvedValue(sdkResult({ loadNumber: "CRF-10535" }));

    vi.spyOn(Deliveries, "create")
      .mockRejectedValueOnce(
        new ApiError("Load number taken", 409, [
          { message: "This load number is already in use", path: "loadNumber" },
        ])
      )
      .mockResolvedValue(
        sdkResult(
          createDeliveryFixture({ id: "delivery-new", loadNumber: "CRF-10535" })
        )
      );

    const user = userEvent.setup();
    renderDialog();

    await fillEssentials(user);
    await user.click(screen.getByRole("button", { name: "Create load" }));

    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Load CRF-10535 created")
    );

    expect(Deliveries.create).toHaveBeenLastCalledWith(
      expect.objectContaining({
        body: expect.objectContaining({ loadNumber: "CRF-10535" }),
      })
    );

    expect(toast.error).not.toHaveBeenCalled();
  });
});
