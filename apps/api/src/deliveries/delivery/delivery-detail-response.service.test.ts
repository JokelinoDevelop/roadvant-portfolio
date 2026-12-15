import type { AuthService } from "@thallesp/nestjs-better-auth";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { mockDeep } from "vitest-mock-extended";
import type { DeepMockProxy } from "vitest-mock-extended";

import type { Auth } from "@/auth/auth.config";

import type { DeliveriesService } from "./deliveries.service";
import { DeliveryDetailResponseService } from "./delivery-detail-response.service";
import type { DeliveryDetailSnapshot } from "./delivery-detail.types";
import type { DeliveryQueriesService } from "./delivery-queries.service";
import type { DeliveryTransactionsService } from "./delivery-transactions.service";

const organizationId = "11111111-1111-4111-8111-111111111111";
const headers = new Headers({ cookie: "session=authenticated" });
type ActiveMemberRole = Awaited<
  ReturnType<AuthService<Auth>["api"]["getActiveMemberRole"]>
>;

function memberRole(role: string): ActiveMemberRole {
  // SAFETY: The service reads only the role from the lookup result.
  return { role } as ActiveMemberRole;
}

function deferred<T>() {
  let resolver: ((value: T) => void) | undefined;

  // SAFETY: The promise is controlled by the test and resolved before assertion.
  // oxlint-disable-next-line promise/avoid-new
  const promise = new Promise<T>((resolve) => {
    resolver = resolve;
  });

  return {
    promise,
    resolve(value: T) {
      if (!resolver) {
        throw new Error("deferred resolver was not initialized");
      }

      resolver(value);
    },
  };
}

function snapshot(): DeliveryDetailSnapshot {
  return {
    id: "22222222-2222-4222-8222-222222222222",
    organizationId,
    customer: {
      id: "33333333-3333-4333-8333-333333333333",
      name: "Customer",

      archivedAt: null,
    },
    loadNumber: "LOAD-100",
    customerReference: null,
    carrierReference: "CARRIER-100",
    notes: "Handle with care",
    rateCents: 250_000,
    carrier: {
      id: "44444444-4444-4444-8444-444444444444",
      name: "Lone Star Freight",
      mcNumber: "123456",
      status: "active",
      archivedAt: null,
    },
    rosterDriver: null,
    carrierRateCents: 210_000,
    driverPayCents: null,
    marginCents: 40_000,
    truckNumber: "T-42",
    trailerNumber: "TR-7",
    equipmentType: null,
    trailerLengthFt: null,
    weightLb: null,
    palletCount: null,
    status: "active",
    createdAt: new Date("2026-09-29T10:00:00.000Z"),
    updatedAt: new Date("2026-09-29T11:00:00.000Z"),
    stops: [],
    currentRequest: null,
    nextStop: null,
    drivingDurationSeconds: null,
    createdBy: null,
    lastCustomerNotice: null,
    remainingDistanceMeters: null,
    remainingDurationSeconds: null,
    eta: null,
    progressMayBeStale: false,
    offRouteMinutes: null,
    stoppedEnRoute: null,
    latestCheckIn: null,
    eligibleActions: [
      "edit",
      "replace_stops",
      "cancel",
      "record_stop_progress",
    ],
  };
}

describe(DeliveryDetailResponseService, () => {
  let authService: DeepMockProxy<AuthService<Auth>>;
  let service: DeliveryDetailResponseService;
  let queries: DeepMockProxy<DeliveryQueriesService>;

  beforeEach(() => {
    authService = mockDeep<AuthService<Auth>>();
    queries = mockDeep<DeliveryQueriesService>();

    service = new DeliveryDetailResponseService(
      authService,
      queries,
      mockDeep<DeliveryTransactionsService>(),
      mockDeep<DeliveriesService>()
    );
  });

  it("keeps every eligible action, in order, and carrier pay for an owner", async () => {
    authService.api.getActiveMemberRole.mockResolvedValue(memberRole("owner"));
    const detail = snapshot();
    const original = structuredClone(detail);

    await expect(
      service.withAllowedActions(organizationId, headers, () =>
        Promise.resolve(detail)
      )
    ).resolves.toMatchObject({
      id: detail.id,
      rateCents: 250_000,
      carrierRateCents: 210_000,
      marginCents: 40_000,
      allowedActions: [
        "edit",
        "replace_stops",
        "cancel",
        "record_stop_progress",
      ],
    });

    expect(detail).toStrictEqual(original);
  });

  it("drops cancel and hides carrier pay for a dispatcher", async () => {
    authService.api.getActiveMemberRole.mockResolvedValue(
      memberRole("dispatcher")
    );

    await expect(
      service.withAllowedActions(organizationId, headers, () =>
        Promise.resolve(snapshot())
      )
    ).resolves.toMatchObject({
      rateCents: 250_000,
      carrierRateCents: null,
      marginCents: null,
      allowedActions: ["edit", "replace_stops", "record_stop_progress"],
    });
  });

  it("allows no actions but shows carrier pay for accounting", async () => {
    authService.api.getActiveMemberRole.mockResolvedValue(
      memberRole("accounting")
    );

    await expect(
      service.withAllowedActions(organizationId, headers, () =>
        Promise.resolve(snapshot())
      )
    ).resolves.toMatchObject({
      carrierRateCents: 210_000,
      marginCents: 40_000,
      allowedActions: [],
    });
  });

  it("combines the permissions of a comma-separated role", async () => {
    authService.api.getActiveMemberRole.mockResolvedValue(
      memberRole("accounting,dispatcher")
    );

    await expect(
      service.withAllowedActions(organizationId, headers, () =>
        Promise.resolve(snapshot())
      )
    ).resolves.toMatchObject({
      carrierRateCents: 210_000,
      allowedActions: ["edit", "replace_stops", "record_stop_progress"],
    });
  });

  it("grants nothing for a role it does not know but still loads the detail", async () => {
    authService.api.getActiveMemberRole.mockResolvedValue(memberRole("member"));
    const detail = snapshot();

    await expect(
      service.withAllowedActions(organizationId, headers, () =>
        Promise.resolve(detail)
      )
    ).resolves.toMatchObject({
      id: detail.id,
      carrierRateCents: null,
      marginCents: null,
      allowedActions: [],
    });
  });

  it("does not run the operation until the role lookup resolves", async () => {
    const pendingRole = deferred<ActiveMemberRole>();
    authService.api.getActiveMemberRole.mockReturnValue(pendingRole.promise);

    const loadDetail = vi.fn<() => Promise<DeliveryDetailSnapshot>>(() =>
      Promise.resolve(snapshot())
    );

    const response = service.withAllowedActions(
      organizationId,
      headers,
      loadDetail
    );

    expect(loadDetail).not.toHaveBeenCalled();
    pendingRole.resolve(memberRole("owner"));

    await expect(response).resolves.toMatchObject({
      allowedActions: [
        "edit",
        "replace_stops",
        "cancel",
        "record_stop_progress",
      ],
    });

    expect(loadDetail).toHaveBeenCalledOnce();
  });

  it("does not run the operation when the role lookup rejects", async () => {
    const failure = new Error("authorization service unavailable");
    authService.api.getActiveMemberRole.mockRejectedValue(failure);

    const loadDetail = vi.fn<() => Promise<DeliveryDetailSnapshot>>(() =>
      Promise.resolve(snapshot())
    );

    await expect(
      service.withAllowedActions(organizationId, headers, loadDetail)
    ).rejects.toBe(failure);

    expect(loadDetail).not.toHaveBeenCalled();
  });

  it("propagates operation failures after the role lookup succeeds", async () => {
    const failure = new Error("delivery operation failed");
    authService.api.getActiveMemberRole.mockResolvedValue(memberRole("owner"));

    await expect(
      service.withAllowedActions(organizationId, headers, () =>
        Promise.reject(failure)
      )
    ).rejects.toBe(failure);
  });

  it("looks up the role once for the exact organization and headers", async () => {
    authService.api.getActiveMemberRole.mockResolvedValue(memberRole("owner"));

    await service.withAllowedActions(organizationId, headers, () =>
      Promise.resolve(snapshot())
    );

    expect(authService.api.getActiveMemberRole).toHaveBeenCalledExactlyOnceWith(
      {
        headers,
        query: { organizationId },
      }
    );
  });
});
