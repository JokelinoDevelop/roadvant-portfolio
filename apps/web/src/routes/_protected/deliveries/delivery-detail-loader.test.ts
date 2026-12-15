import { Deliveries, DeliveryActivity, Legal } from "@roadvant/api-client";
import { QueryClient } from "@tanstack/react-query";
import { createMemoryHistory, createRouter } from "@tanstack/react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { deliveriesKeys } from "@/features/deliveries/deliveries.queries";
import { createActivityFixture } from "@/features/deliveries/shared/testing/activity-fixture";
import { createDeliveryFixture } from "@/features/deliveries/shared/testing/delivery-fixture";
import { routeTree } from "@/routeTree.gen";

vi.mock(import("@/lib/better-auth/auth-client"), async (importOriginal) => {
  const actual = await importOriginal();

  // SAFETY: The protected route reads only activeOrganizationId and passes its session through.
  const session = {
    data: {
      session: { activeOrganizationId: "organization-1" },
      user: {},
    },
    error: null,
  } as Awaited<ReturnType<typeof actual.authClient.getSession>>;

  const getSession = vi
    .fn<typeof actual.authClient.getSession>()
    .mockResolvedValue(session);

  const authClient = new Proxy(actual.authClient, {
    get(_target, property) {
      if (property === "getSession") {
        return getSession;
      }
    },
  });

  return { ...actual, authClient };
});

const organizationId = "organization-1";
// A real id: the route answers a malformed one with "not found" without loading.
const deliveryId = "33333333-3333-4333-8333-333333333333";
const detailKey = deliveriesKeys.detail(organizationId, deliveryId);

describe("delivery detail route loader", () => {
  beforeEach(() => {
    // The signed-in user has accepted the current terms, so the gate lets them in.
    vi.spyOn(Legal, "get").mockResolvedValue({
      data: {
        hasAcceptedCurrent: true,
        current: { termsVersion: "v1", privacyVersion: "v1" },
      },
      request: new Request("http://localhost"),
      response: new Response(),
    });

    vi.spyOn(DeliveryActivity, "listActivity").mockResolvedValue({
      data: createActivityFixture(),
      request: new Request("http://localhost"),
      response: new Response(),
    });
  });

  afterEach(() => vi.restoreAllMocks());

  it("prefetches the activity page from the URL even if its read fails, preserving detail data", async () => {
    const queryClient = createQueryClient();
    queryClient.setQueryData(detailKey, createDeliveryFixture());

    const list = vi
      .mocked(DeliveryActivity.listActivity)
      .mockRejectedValueOnce(new Error("Offline"));

    const router = createRouter({
      context: { queryClient },
      history: createMemoryHistory({
        initialEntries: [`/deliveries/${deliveryId}?activityPage=2`],
      }),
      routeTree,
    });

    await router.load();

    expect(list).toHaveBeenCalledWith({
      path: { id: deliveryId },
      query: { page: 2, pageSize: 30 },
      throwOnError: true,
    });

    expect(queryClient.getQueryData(detailKey)).toMatchObject({
      loadNumber: "LOAD-1",
    });

    expect(
      queryClient.getQueryState([
        "deliveries",
        "activity",
        organizationId,
        deliveryId,
        2,
      ])?.status
    ).toBe("error");

    queryClient.clear();
  });

  it("prefetches activity data into the cache", async () => {
    const queryClient = createQueryClient();
    queryClient.setQueryData(detailKey, createDeliveryFixture());
    await runDetailLoader(queryClient);

    expect(
      queryClient.getQueryData([
        "deliveries",
        "activity",
        organizationId,
        deliveryId,
        1,
      ])
    ).toStrictEqual(createActivityFixture());

    queryClient.clear();
  });

  it("refreshes an expired cached detail before resolving", async () => {
    const queryClient = createQueryClient();

    queryClient.setQueryData(
      detailKey,
      createDeliveryFixture({ loadNumber: "OLD-LOAD" }),
      { updatedAt: Date.now() - 61_000 }
    );

    const freshDetail = createDeliveryFixture({ loadNumber: "NEW-LOAD" });

    const get = vi.spyOn(Deliveries, "get").mockResolvedValue({
      data: freshDetail,
      request: new Request("http://localhost"),
      response: new Response(),
    });

    await runDetailLoader(queryClient);

    expect(get).toHaveBeenCalledOnce();

    expect(queryClient.getQueryData(detailKey)).toMatchObject({
      loadNumber: "NEW-LOAD",
    });

    queryClient.clear();
  });

  it("uses a fresh cached detail without another SDK read", async () => {
    const queryClient = createQueryClient();

    queryClient.setQueryData(
      detailKey,
      createDeliveryFixture({ loadNumber: "CACHED-LOAD" })
    );

    const get = vi.spyOn(Deliveries, "get");

    await runDetailLoader(queryClient);

    expect(get).not.toHaveBeenCalled();

    expect(queryClient.getQueryData(detailKey)).toMatchObject({
      loadNumber: "CACHED-LOAD",
    });

    queryClient.clear();
  });
});

function createQueryClient() {
  return new QueryClient({ defaultOptions: { queries: { retry: false } } });
}

async function runDetailLoader(queryClient: QueryClient) {
  const router = createRouter({
    context: { queryClient },
    history: createMemoryHistory({
      initialEntries: [`/deliveries/${deliveryId}`],
    }),
    routeTree,
  });

  await router.load();
}
