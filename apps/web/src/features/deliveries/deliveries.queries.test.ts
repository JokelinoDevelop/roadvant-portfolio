import { Deliveries } from "@roadvant/api-client";
import type {
  DeliveryDetailResponseDtoOutput,
  DeliveryListResponseDtoOutput,
} from "@roadvant/api-client";
import { QueryClient } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";

import { deliveriesKeys, deliveriesQueries } from "./deliveries.queries";
import type { DeliveryListSearch } from "./shared/delivery-list-search";

const emptyResponse: DeliveryListResponseDtoOutput = {
  data: [],
  meta: {
    page: 2,
    pageCount: 3,
    pageSize: 25,
    statusCounts: {},
    today: { drops: 0, late: 0, onSite: 0, pickups: 0 },
    attentionCount: 0,
    closeOutCount: 0,
    snoozedCount: 0,
    total: 51,
  },
};

const detailResponse: DeliveryDetailResponseDtoOutput = {
  allowedActions: ["edit"],
  carrierReference: null,
  createdAt: "2026-09-25T10:00:00.000Z",
  customer: {
    id: "11111111-1111-4111-8111-111111111111",
    name: "Acme Logistics",

    archivedAt: null,
  },
  currentRequest: null,
  customerReference: null,
  id: "delivery-1",
  loadNumber: "ORG-1-LOAD",
  nextStop: null,
  remainingDistanceMeters: null,
  remainingDurationSeconds: null,
  drivingDurationSeconds: null,
  createdBy: null,
  lastCustomerNotice: null,
  eta: null,
  progressMayBeStale: false,
  offRouteMinutes: null,
  stoppedEnRoute: null,
  latestCheckIn: null,
  notes: null,
  organizationId: "organization-1",
  rateCents: null,
  carrier: null,
  rosterDriver: null,
  carrierRateCents: null,
  driverPayCents: null,
  marginCents: null,
  truckNumber: null,
  trailerNumber: null,
  equipmentType: null,
  palletCount: null,
  trailerLengthFt: null,
  weightLb: null,
  status: "draft",
  stops: [],
  updatedAt: "2026-09-25T10:00:00.000Z",
};

describe("deliveries list queries", () => {
  afterEach(() => vi.restoreAllMocks());

  it("keys by organization and URL list parameters and asks for newest updates first", async () => {
    vi.spyOn(Deliveries, "list").mockResolvedValue({
      data: emptyResponse,
      request: new Request("http://localhost"),
      response: new Response(),
    });

    const params = {
      page: 2,
      pageSize: 25,
      search: "load-42",
      status: "active",
    } satisfies DeliveryListSearch;

    const queryClient = new QueryClient();

    await queryClient.query(deliveriesQueries.list("organization-1", params));

    expect(
      deliveriesKeys.list({ organizationId: "organization-1", query: params })
    ).toStrictEqual(["deliveries", "list", "organization-1", params]);

    expect(Deliveries.list).toHaveBeenCalledWith({
      query: {
        page: 2,
        pageSize: 25,
        search: "load-42",
        sort: "desc",
        sortBy: "updatedAt",
        status: "active",
      },
      throwOnError: true,
    });

    queryClient.clear();
  });

  it("asks for one carrier's loads without sharing a cache entry with the unfiltered list", async () => {
    vi.spyOn(Deliveries, "list").mockResolvedValue({
      data: emptyResponse,
      request: new Request("http://localhost"),
      response: new Response(),
    });

    const queryClient = new QueryClient();

    const unfiltered = {
      page: 1,
      pageSize: 10,
      search: "",
      status: "all",
    } as const;

    const carrierId = "33333333-3333-4333-8333-333333333333";

    await queryClient.query(
      deliveriesQueries.list("organization-1", unfiltered)
    );

    await queryClient.query(
      deliveriesQueries.list("organization-1", { ...unfiltered, carrierId })
    );

    expect(Deliveries.list).toHaveBeenCalledTimes(2);

    expect(Deliveries.list).toHaveBeenLastCalledWith({
      query: {
        carrierId,
        page: 1,
        pageSize: 10,
        sort: "desc",
        sortBy: "updatedAt",
      },
      throwOnError: true,
    });

    queryClient.clear();
  });

  it("omits the all-status filter from the API request", async () => {
    vi.spyOn(Deliveries, "list").mockResolvedValue({
      data: emptyResponse,
      request: new Request("http://localhost"),
      response: new Response(),
    });

    const queryClient = new QueryClient();

    await queryClient.query(
      deliveriesQueries.list("organization-1", {
        page: 1,
        pageSize: 10,
        search: "",
        status: "all",
      })
    );

    expect(Deliveries.list).toHaveBeenCalledWith({
      query: { page: 1, pageSize: 10, sort: "desc", sortBy: "updatedAt" },
      throwOnError: true,
    });

    queryClient.clear();
  });

  it.each([
    ["ongoing", { sortBy: "urgency" }],
    ["history", { sort: "desc", sortBy: "updatedAt" }],
  ] as const)(
    "sends the %s view and its ordering to the server before pagination",
    async (status, ordering) => {
      vi.spyOn(Deliveries, "list").mockResolvedValue({
        data: emptyResponse,
        request: new Request("http://localhost"),
        response: new Response(),
      });

      const queryClient = new QueryClient();

      await queryClient.query(
        deliveriesQueries.list("organization-1", {
          page: 2,
          pageSize: 25,
          search: "LOAD",
          status,
        })
      );

      expect(Deliveries.list).toHaveBeenCalledWith({
        query: {
          page: 2,
          pageSize: 25,
          search: "LOAD",
          ...ordering,
          view: status,
        },
        throwOnError: true,
      });

      queryClient.clear();
    }
  );

  it("orders a time view soonest first unless another ordering is chosen", async () => {
    vi.spyOn(Deliveries, "list").mockResolvedValue({
      data: emptyResponse,
      request: new Request("http://localhost"),
      response: new Response(),
    });

    const queryClient = new QueryClient();

    const today = {
      page: 1,
      pageSize: 10,
      search: "",
      status: "today",
    } as const;

    await queryClient.query(deliveriesQueries.list("organization-1", today));

    expect(Deliveries.list).toHaveBeenLastCalledWith({
      query: {
        page: 1,
        pageSize: 10,
        sort: "asc",
        sortBy: "nextAppointment",
        view: "today",
      },
      throwOnError: true,
    });

    await queryClient.query(
      deliveriesQueries.list("organization-1", {
        ...today,
        sort: "updated_desc",
      })
    );

    expect(Deliveries.list).toHaveBeenLastCalledWith({
      query: {
        page: 1,
        pageSize: 10,
        sort: "desc",
        sortBy: "updatedAt",
        view: "today",
      },
      throwOnError: true,
    });

    queryClient.clear();
  });

  it("invalidates only list queries for the selected organization", async () => {
    const queryClient = new QueryClient();
    const query = { page: 1, pageSize: 10, search: "", status: "all" } as const;

    const organizationOneKey = deliveriesKeys.list({
      organizationId: "organization-1",
      query,
    });

    const organizationTwoKey = deliveriesKeys.list({
      organizationId: "organization-2",
      query,
    });

    queryClient.setQueryData(organizationOneKey, emptyResponse);
    queryClient.setQueryData(organizationTwoKey, emptyResponse);

    await queryClient.invalidateQueries({
      queryKey: deliveriesKeys.organizationLists("organization-1"),
    });

    expect(
      queryClient.getQueryState(organizationOneKey)?.isInvalidated
    ).toBeTruthy();

    expect(
      queryClient.getQueryState(organizationTwoKey)?.isInvalidated
    ).toBeFalsy();

    queryClient.clear();
  });

  it("fetches a delivery by ID without sharing its cached detail across organizations", async () => {
    const get = vi.spyOn(Deliveries, "get").mockResolvedValue({
      data: detailResponse,
      request: new Request("http://localhost"),
      response: new Response(),
    });

    const queryClient = new QueryClient();

    await queryClient.query(
      deliveriesQueries.detail("organization-1", "delivery-1")
    );

    await queryClient.query(
      deliveriesQueries.detail("organization-2", "delivery-1")
    );

    expect(get).toHaveBeenCalledTimes(2);

    expect(get).toHaveBeenCalledWith({
      path: { id: "delivery-1" },
      throwOnError: true,
    });

    queryClient.clear();
  });
});
