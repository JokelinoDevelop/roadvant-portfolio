import { Deliveries, Stops } from "@roadvant/api-client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import type { PropsWithChildren } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { DeliveryDetail } from "../deliveries.types";
import { useEditDeliveryDetails } from "../edit-details/edit-details.mutation";
import { useDeliveryLifecycle } from "../lifecycle/delivery-lifecycle.mutation";
import { createActivityFixture } from "../shared/testing/activity-fixture";
import { createDeliveryFixture } from "../shared/testing/delivery-fixture";
import { useCreateStop } from "../stops/editor/create-stop.mutation";
import { useUpdateStop } from "../stops/editor/update-stop.mutation";
import { useMoveStop } from "../stops/move-stop.mutation";
import { useSetStopMilestone } from "../stops/progress/set-stop-milestone.mutation";
import { useRemoveStop } from "../stops/remove-stop.mutation";

const organizationId = "organization-1";
const id = "delivery-1";

function useWrites() {
  return {
    edit: useEditDeliveryDetails(organizationId, id),
    lifecycle: useDeliveryLifecycle(organizationId, id),
    create: useCreateStop(organizationId, id),
    update: useUpdateStop(organizationId, id),
    move: useMoveStop(organizationId, id),
    milestone: useSetStopMilestone(organizationId, id),
    remove: useRemoveStop(organizationId, id),
  };
}

const actions = {
  edit: (writes) => writes.edit.mutateAsync({ notes: "Updated" }),
  cancel: (writes) => writes.lifecycle.mutateAsync("cancel"),
  complete: (writes) => writes.lifecycle.mutateAsync("complete"),
  create: (writes) =>
    writes.create.mutateAsync({ type: "pickup", timeZone: "UTC" }),
  update: (writes) =>
    writes.update.mutateAsync({
      stopId: "stop-1",
      body: { locationName: "New warehouse" },
    }),
  move: (writes) =>
    writes.move.mutateAsync({ stopId: "stop-1", body: { direction: "down" } }),
  milestone: (writes) =>
    writes.milestone.mutateAsync({
      stopId: "stop-1",
      type: "arrival",
      body: { value: "2026-09-24T07:00:00Z" },
    }),
  remove: (writes) => writes.remove.mutateAsync({ stopId: "stop-1" }),
} satisfies Record<
  string,
  (writes: ReturnType<typeof useWrites>) => Promise<DeliveryDetail>
>;

describe("activity refresh after delivery writes", () => {
  afterEach(() => vi.restoreAllMocks());

  it.each(Object.entries(actions))(
    "invalidates every activity page of this delivery after %s, preserving other caches",
    async (_name, action) => {
      const response = {
        data: createDeliveryFixture(),
        request: new Request("http://localhost"),
        response: new Response(),
      };

      vi.spyOn(Deliveries, "update").mockResolvedValue(response);
      vi.spyOn(Deliveries, "cancel").mockResolvedValue(response);
      vi.spyOn(Deliveries, "complete").mockResolvedValue(response);
      vi.spyOn(Stops, "createStop").mockResolvedValue(response);
      vi.spyOn(Stops, "updateStop").mockResolvedValue(response);
      vi.spyOn(Stops, "moveStop").mockResolvedValue(response);
      vi.spyOn(Stops, "setMilestone").mockResolvedValue(response);
      vi.spyOn(Stops, "removeStop").mockResolvedValue(response);
      const queryClient = new QueryClient();
      const firstPage = ["deliveries", "activity", organizationId, id, 1];
      const secondPage = ["deliveries", "activity", organizationId, id, 2];
      const otherOrg = ["deliveries", "activity", "organization-2", id, 1];

      const otherDelivery = [
        "deliveries",
        "activity",
        organizationId,
        "delivery-2",
        1,
      ];

      for (const key of [firstPage, secondPage, otherOrg, otherDelivery]) {
        queryClient.setQueryData(key, createActivityFixture());
      }

      const wrapper = ({ children }: PropsWithChildren) => (
        <QueryClientProvider client={queryClient}>
          {children}
        </QueryClientProvider>
      );

      const { result } = renderHook(useWrites, { wrapper });

      await act(async () => {
        await action(result.current);
      });

      expect(queryClient.getQueryState(firstPage)?.isInvalidated).toBeTruthy();
      expect(queryClient.getQueryState(secondPage)?.isInvalidated).toBeTruthy();
      expect(queryClient.getQueryState(otherOrg)?.isInvalidated).toBeFalsy();

      expect(
        queryClient.getQueryState(otherDelivery)?.isInvalidated
      ).toBeFalsy();

      queryClient.clear();
    }
  );
});
