import { ApiError, Stops } from "@roadvant/api-client";
import {
  QueryClient,
  QueryClientProvider,
  QueryObserver,
} from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { deliveriesKeys, deliveriesQueries } from "../deliveries.queries";
import { createDeliveryFixture } from "../shared/testing/delivery-fixture";
import { useCreateStop } from "./editor/create-stop.mutation";
import { useUpdateStop } from "./editor/update-stop.mutation";
import { useMoveStop } from "./move-stop.mutation";
import { useSetStopMilestone } from "./progress/set-stop-milestone.mutation";
import { useRemoveStop } from "./remove-stop.mutation";

const detailKey = deliveriesKeys.detail("organization-1", "delivery-1");

const actions = [
  {
    api: "createStop",
    useSave: () => {
      const mutation = useCreateStop("organization-1", "delivery-1");

      return () => mutation.mutateAsync({ type: "pickup" });
    },
  },
  {
    api: "updateStop",
    useSave: () => {
      const mutation = useUpdateStop("organization-1", "delivery-1");

      return () =>
        mutation.mutateAsync({
          stopId: "stop-1",
          body: { instructions: "Saved instructions" },
        });
    },
  },
  {
    api: "moveStop",
    useSave: () => {
      const mutation = useMoveStop("organization-1", "delivery-1");

      return () =>
        mutation.mutateAsync({ stopId: "stop-1", body: { direction: "down" } });
    },
  },
  {
    api: "removeStop",
    useSave: () => {
      const mutation = useRemoveStop("organization-1", "delivery-1");

      return () => mutation.mutateAsync({ stopId: "stop-1" });
    },
  },
  {
    api: "setMilestone",
    useSave: () => {
      const mutation = useSetStopMilestone("organization-1", "delivery-1");

      return () =>
        mutation.mutateAsync({
          stopId: "stop-1",
          type: "arrival",
          body: { value: "2026-09-24T11:00:00Z" },
        });
    },
  },
] as const;

function response(data: ReturnType<typeof createDeliveryFixture>) {
  return {
    data,
    request: new Request("http://localhost"),
    response: new Response(),
  };
}

function setup() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );

  return { client, wrapper };
}

describe("stop mutation cache", () => {
  afterEach(() => vi.restoreAllMocks());

  it.each(actions)(
    "keeps the saved $api response when a follow-up read is unavailable",
    async ({ api, useSave }) => {
      const { client, wrapper } = setup();
      const original = createDeliveryFixture();

      const saved = createDeliveryFixture({
        updatedAt: "2026-09-24T11:00:00Z",
        notes: "Saved delivery",
      });

      client.setQueryData(detailKey, original);

      const observer = new QueryObserver(client, {
        ...deliveriesQueries.detail("organization-1", "delivery-1"),
        queryFn: () => Promise.reject(new ApiError("Refresh unavailable", 500)),
      });

      const unsubscribe = observer.subscribe(() => {});
      vi.spyOn(Stops, api).mockResolvedValue(response(saved));
      const { result, unmount } = renderHook(useSave, { wrapper });

      try {
        await act(async () => {
          await result.current();
        });

        expect(client.getQueryData(detailKey)).toStrictEqual(saved);
      } finally {
        unmount();
        unsubscribe();
        client.clear();
      }
    }
  );

  it.each(actions)(
    "does not overwrite newer cached delivery data with an older $api response",
    async ({ api, useSave }) => {
      const { client, wrapper } = setup();

      const newer = createDeliveryFixture({
        updatedAt: "2026-09-24T12:00:00Z",
        notes: "Newer delivery",
      });

      client.setQueryData(detailKey, newer);
      vi.spyOn(Stops, api).mockResolvedValue(response(createDeliveryFixture()));
      const { result, unmount } = renderHook(useSave, { wrapper });

      try {
        await act(async () => {
          await result.current();
        });

        expect(client.getQueryData(detailKey)).toStrictEqual(newer);
      } finally {
        unmount();
        client.clear();
      }
    }
  );

  it("serializes stop writes so equal-timestamp responses cannot roll the cache back", async () => {
    const { client, wrapper } = setup();

    const first =
      Promise.withResolvers<
        Awaited<ReturnType<typeof Stops.updateStop<true>>>
      >();

    const update = vi.spyOn(Stops, "updateStop").mockReturnValue(first.promise);
    const moved = createDeliveryFixture({ notes: "After both writes" });
    const move = vi.spyOn(Stops, "moveStop").mockResolvedValue(response(moved));
    client.setQueryData(detailKey, createDeliveryFixture());

    const { result, unmount } = renderHook(
      () => ({
        update: useUpdateStop("organization-1", "delivery-1"),
        move: useMoveStop("organization-1", "delivery-1"),
      }),
      { wrapper }
    );

    try {
      let updating: Promise<ReturnType<typeof createDeliveryFixture>>;
      let moving: Promise<ReturnType<typeof createDeliveryFixture>>;

      await act(async () => {
        updating = result.current.update.mutateAsync({
          stopId: "stop-1",
          body: { instructions: "Changed" },
        });

        moving = result.current.move.mutateAsync({
          stopId: "stop-2",
          body: { direction: "up" },
        });

        await Promise.resolve();
      });

      expect(update).toHaveBeenCalledOnce();
      expect(move).not.toHaveBeenCalled();

      await act(async () => {
        first.resolve(
          response(createDeliveryFixture({ notes: "After first write" }))
        );

        await Promise.all([updating, moving]);
      });

      expect(client.getQueryData(detailKey)).toStrictEqual(moved);
    } finally {
      unmount();
      client.clear();
    }
  });
});
