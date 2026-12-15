import {
  Accessorials,
  ApiError,
  BrokerDocuments,
  BrokerProof,
  Deliveries,
  DeliveryActivity,
  StopVisits,
  TrackingHistory,
  TripSummary,
} from "@roadvant/api-client";
import type {
  TrackingPointsResponseDtoOutput,
  TrackingSessionsResponseDtoOutput,
} from "@roadvant/api-client";
import { focusManager } from "@tanstack/react-query";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createActivityFixture } from "../shared/testing/activity-fixture";
import { createDeliveryFixture } from "../shared/testing/delivery-fixture";
import { renderDeliveryRoute } from "../shared/testing/render-delivery-route";
import type { TrackingMapPoint } from "./tracking-map-layers";

// jsdom has no WebGL, so the MapLibre canvas is replaced by a list of
// selectable dots. The card's paging, merging and selection stay real.
vi.mock(import("./delivery-tracking-map.client"), () => ({
  default: ({
    points,
    onSelectPoint,
  }: {
    points: TrackingMapPoint[];
    onSelectPoint: (pointId: string | null) => void;
  }) => (
    <ul aria-label="Map dots">
      {points.map((dot) => (
        <li key={dot.id}>
          <button onClick={() => onSelectPoint(dot.id)} type="button">
            Dot {dot.id}
          </button>
        </li>
      ))}
    </ul>
  ),
}));

const firstSessionId = "11111111-1111-4111-8111-111111111111";
const secondSessionId = "22222222-2222-4222-8222-222222222222";

const sessions: TrackingSessionsResponseDtoOutput = {
  data: [
    {
      id: firstSessionId,
      requestId: "33333333-3333-4333-8333-333333333333",
      driver: { id: "driver-1", name: "Ana Driver", email: "ana@example.test" },
      startedAt: "2026-11-01T08:00:00.000Z",
      endedAt: "2026-11-01T09:00:00.000Z",
      endReason: "driver_stop",
    },
    {
      id: secondSessionId,
      requestId: "44444444-4444-4444-8444-444444444444",
      driver: { id: "driver-2", name: "Bo Driver", email: "bo@example.test" },
      startedAt: "2026-11-01T10:00:00.000Z",
      endedAt: null,
      endReason: null,
    },
  ],
};

function point(
  id: string,
  sessionId: string,
  sequence: number
): TrackingPointsResponseDtoOutput["data"][number] {
  return {
    id,
    sessionId,
    sequence,
    capturedAt: new Date(
      Date.parse("2026-11-01T08:00:00.000Z") + sequence * 60_000
    ).toISOString(),
    latitude: 41.99,
    longitude: 21.43,
    accuracy: 12.4,
  };
}

function response<T>(data: T) {
  return {
    data,
    request: new Request("http://localhost"),
    response: new Response(),
  };
}

function pointsPage(
  data: TrackingPointsResponseDtoOutput["data"],
  nextCursor: string | null
) {
  return response({ data, nextCursor });
}

const firstPage = pointsPage(
  [point("p-0", firstSessionId, 0), point("p-1", firstSessionId, 1)],
  "cursor-1"
);

// Repeats p-1 as an overlapping page would after a concurrent refresh.
const lastPage = pointsPage(
  [point("p-1", firstSessionId, 1), point("p-2", secondSessionId, 0)],
  null
);

/** The map with the recorded route is on the load's Overview. */
function renderDetail() {
  return renderDeliveryRoute({ initialEntry: "/deliveries/delivery-1" });
}

describe("delivery location history", () => {
  beforeEach(() => {
    vi.spyOn(window, "scrollTo").mockImplementation(() => {});

    vi.spyOn(Deliveries, "get").mockResolvedValue(
      response(createDeliveryFixture())
    );

    vi.spyOn(DeliveryActivity, "listActivity").mockResolvedValue(
      response(createActivityFixture([]))
    );

    vi.spyOn(TrackingHistory, "listSessions").mockResolvedValue(
      response(sessions)
    );

    // The detail page also shows proof of delivery and accessorials; neither is under test here.
    vi.spyOn(BrokerProof, "get").mockResolvedValue(
      response({ stops: [], urlsExpireAt: "2026-11-10T12:00:00.000Z" })
    );

    vi.spyOn(Accessorials, "list").mockResolvedValue(
      response({
        currentRules: {
          freeMinutes: 120,
          rateCents: null,
          roundingMinutes: 15,
          currency: "USD",
          source: "organization",
        },
        stops: [],
        carrier: null,
        accessorials: [],
        totals: { receivable: [], payable: [] },
        urlsExpireAt: "2026-11-10T12:00:00.000Z",
      })
    );

    vi.spyOn(BrokerDocuments, "list").mockResolvedValue(response({ data: [] }));

    vi.spyOn(StopVisits, "list").mockResolvedValue(response({ data: [] }));

    vi.spyOn(TripSummary, "get").mockResolvedValue(
      response({
        inProgress: false,
        trackedFrom: null,
        trackedUntil: null,
        distanceMeters: 0,
        drivingMinutes: 0,
        stoppedMinutes: 0,
        untrackedMinutes: 0,
        stopPeriodCount: 0,
        sampleCount: 0,
        discardedSampleCount: 0,
        stops: [],
        routeHistoryRemovedAt: null,
      })
    );
  });

  afterEach(() => vi.restoreAllMocks());

  it("follows cursors to the end of history and merges overlapping pages", async () => {
    const listPoints = vi
      .spyOn(TrackingHistory, "listPoints")
      .mockResolvedValueOnce(firstPage)
      .mockResolvedValueOnce(lastPage);

    await renderDetail();

    // The map chunk is lazy-loaded, so it appears after the pages arrive.
    const mapDots = await screen.findByRole("list", { name: "Map dots" });

    await waitFor(() =>
      expect(within(mapDots).getAllByRole("button")).toHaveLength(3)
    );

    expect(
      listPoints.mock.calls.map(([options]) => options.query)
    ).toStrictEqual([{}, { cursor: "cursor-1" }]);
  });

  it("never presents a partial history: a failed page fails the load and a retry restarts from the first page", async () => {
    let secondPageWorks = false;

    const listPoints = vi
      .spyOn(TrackingHistory, "listPoints")
      .mockImplementation((options): Promise<typeof firstPage> => {
        if (!options.query?.cursor) {
          return Promise.resolve(firstPage);
        }

        return secondPageWorks
          ? Promise.resolve(lastPage)
          : Promise.reject<typeof firstPage>(
              new ApiError("Service unavailable", 500)
            );
      });

    const user = userEvent.setup();
    await renderDetail();

    const retry = await screen.findByRole("button", { name: "Try again" });

    // The first page alone is never shown as the history.
    expect(screen.queryByRole("button", { name: /^Dot /u })).toBeNull();

    secondPageWorks = true;
    await user.click(retry);

    await waitFor(() =>
      expect(screen.getAllByRole("button", { name: /^Dot /u })).toHaveLength(3)
    );

    // Every attempt starts again from the first page.
    const queries = listPoints.mock.calls.map(([options]) => options.query);

    const restartsEachTime = queries.every(
      (query, index) =>
        !query?.cursor || (index > 0 && !queries[index - 1]?.cursor)
    );

    expect(restartsEachTime).toBeTruthy();

    expect(queries.at(-1)).toStrictEqual({ cursor: "cursor-1" });
  });

  it("keeps earlier points and reports a failed refresh instead of claiming missing history", async () => {
    vi.spyOn(TrackingHistory, "listPoints")
      .mockResolvedValueOnce(firstPage)
      .mockResolvedValueOnce(lastPage)
      .mockRejectedValue(new ApiError("Service unavailable", 500));

    const user = userEvent.setup();
    await renderDetail();

    await waitFor(() =>
      expect(screen.getAllByRole("button", { name: /^Dot /u })).toHaveLength(3)
    );

    await user.click(
      screen.getByRole("button", { name: "Refresh location history" })
    );

    await expect(screen.findByRole("alert")).resolves.toHaveTextContent(
      "Refresh failed; showing the 3 locations loaded earlier."
    );

    expect(screen.getAllByRole("button", { name: /^Dot /u })).toHaveLength(3);
  });

  it("requests only the chosen session and keeps the choice in the URL", async () => {
    const listPoints = vi
      .spyOn(TrackingHistory, "listPoints")
      .mockImplementation((options) =>
        Promise.resolve(
          options.query?.sessionId === secondSessionId
            ? pointsPage([point("p-2", secondSessionId, 0)], null)
            : pointsPage([point("p-0", firstSessionId, 0)], null)
        )
      );

    const user = userEvent.setup();

    // Each driver's tracking is listed with the trip, on the Activity tab.
    const { router } = await renderDeliveryRoute({
      initialEntry: "/deliveries/delivery-1?tab=history",
    });

    await user.click(
      await screen.findByRole("button", {
        name: "Show Bo Driver's tracking on the map, part 2",
      })
    );

    await waitFor(() =>
      expect(router.state.location.search).toMatchObject({
        trackingSession: secondSessionId,
      })
    );

    expect(listPoints).toHaveBeenLastCalledWith({
      path: { deliveryId: "delivery-1" },
      query: { sessionId: secondSessionId },
      signal: expect.any(AbortSignal),
      throwOnError: true,
    });

    await expect(
      screen.findByRole("button", { name: "Dot p-2" })
    ).resolves.toBeVisible();

    expect(screen.queryByRole("button", { name: "Dot p-0" })).toBeNull();
  });

  it("shows the selected sample's capture time, driver and accuracy", async () => {
    vi.spyOn(TrackingHistory, "listPoints").mockResolvedValue(
      pointsPage([point("p-2", secondSessionId, 5)], null)
    );

    const user = userEvent.setup();
    await renderDetail();

    await user.click(await screen.findByRole("button", { name: "Dot p-2" }));

    const details = screen.getByLabelText("Selected location");

    // No organization is cached here, so the zone falls back to labelled UTC.
    expect(details).toHaveTextContent("Nov 1, 8:05:00 AM UTC");
    expect(details).toHaveTextContent("Bo Driver");
    expect(details).toHaveTextContent("Within 12 m");
  });

  describe("live refresh", () => {
    beforeEach(() => {
      vi.useFakeTimers({ shouldAdvanceTime: true });

      vi.spyOn(TrackingHistory, "listPoints").mockResolvedValue(
        pointsPage([point("p-0", secondSessionId, 0)], null)
      );
    });

    afterEach(() => {
      focusManager.setFocused(undefined);
      vi.useRealTimers();
    });

    it("refreshes every minute while the delivery is active and the tab is visible", async () => {
      vi.mocked(Deliveries.get).mockResolvedValue(
        response(createDeliveryFixture({ status: "active" }))
      );

      await renderDetail();
      await screen.findByRole("button", { name: "Dot p-0" });

      const sessionsBefore = vi.mocked(TrackingHistory.listSessions).mock.calls
        .length;

      const pointsBefore = vi.mocked(TrackingHistory.listPoints).mock.calls
        .length;

      await vi.advanceTimersByTimeAsync(60_000);

      await waitFor(() =>
        expect(
          vi.mocked(TrackingHistory.listSessions).mock.calls.length
        ).toBeGreaterThan(sessionsBefore)
      );

      expect(
        vi.mocked(TrackingHistory.listPoints).mock.calls.length
      ).toBeGreaterThan(pointsBefore);

      // A hidden tab stops polling.
      focusManager.setFocused(false);

      const sessionsWhileHidden = vi.mocked(TrackingHistory.listSessions).mock
        .calls.length;

      await vi.advanceTimersByTimeAsync(180_000);

      expect(vi.mocked(TrackingHistory.listSessions)).toHaveBeenCalledTimes(
        sessionsWhileHidden
      );
    });

    it("does not poll a completed delivery", async () => {
      vi.mocked(Deliveries.get).mockResolvedValue(
        response(createDeliveryFixture({ status: "completed" }))
      );

      await renderDetail();
      await screen.findByRole("button", { name: "Dot p-0" });

      const sessionsBefore = vi.mocked(TrackingHistory.listSessions).mock.calls
        .length;

      await vi.advanceTimersByTimeAsync(180_000);

      expect(vi.mocked(TrackingHistory.listSessions)).toHaveBeenCalledTimes(
        sessionsBefore
      );
    });
  });
});
