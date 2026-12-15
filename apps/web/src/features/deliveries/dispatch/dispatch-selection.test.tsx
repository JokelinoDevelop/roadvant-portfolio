import { Deliveries, DeliveryActivity } from "@roadvant/api-client";
import type { DeliveryListResponseDtoOutput } from "@roadvant/api-client";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createActivityFixture } from "../shared/testing/activity-fixture";
import { createDeliveryFixture } from "../shared/testing/delivery-fixture";
import { renderDeliveryRoute } from "../shared/testing/render-delivery-route";

type ListRow = DeliveryListResponseDtoOutput["data"][number];

const nextStop = {
  appointmentEnd: null,
  appointmentStart: null,
  arrivedAt: null,
  departedAt: null,
  id: "stop-1",
  locationName: "Riverbend Foods",
  position: 0,
  timeZone: "America/Chicago",
  type: "pickup" as const,
};

function listRow(overrides: Partial<ListRow>): ListRow {
  return {
    allowedActions: [],
    attentionReasons: [],
    attentionSnoozedUntil: null,
    finalStop: null,
    carrier: null,
    rosterDriver: null,
    rateCents: null,
    carrierRateCents: null,
    driverPayCents: null,
    marginCents: null,
    truckNumber: null,
    trailerNumber: null,
    currentRequest: null,
    customer: {
      archivedAt: null,
      id: "11111111-1111-4111-8111-111111111111",
      name: "Acme Logistics",
    },
    destination: null,
    id: "delivery-1",
    loadNumber: "LOAD-1",
    nextStop,
    origin: null,
    status: "active",
    stopProgress: { completed: 0, total: 1 },
    tracking: null,
    latestCheckIn: null,
    updatedAt: "2026-09-23T10:00:00.000Z",
    ...overrides,
  };
}

function sdkResult<T>(data: T) {
  return {
    data,
    request: new Request("http://localhost"),
    response: new Response(),
  };
}

type ListMeta = DeliveryListResponseDtoOutput["meta"];

function mockList(rows: ListRow[], meta: Partial<ListMeta> = {}) {
  vi.spyOn(Deliveries, "list").mockResolvedValue(
    sdkResult({
      data: rows,
      meta: {
        page: 1,
        pageCount: 1,
        pageSize: 10,
        statusCounts: {},
        today: { drops: 0, late: 0, onSite: 0, pickups: 0 },
        attentionCount: 0,
        closeOutCount: 0,
        snoozedCount: 0,
        total: rows.length,
        ...meta,
      },
    })
  );
}

function rowFor(loadNumber: string) {
  return screen.findByRole("row", { name: new RegExp(loadNumber, "u") });
}

const first = "11111111-1111-4111-8111-000000000001";
const second = "11111111-1111-4111-8111-000000000002";

describe("selecting a load on the dispatch board", () => {
  beforeEach(() => {
    vi.spyOn(window, "scrollTo").mockImplementation(() => {});

    vi.spyOn(DeliveryActivity, "listActivity").mockResolvedValue(
      sdkResult(createActivityFixture())
    );

    mockList([
      listRow({ id: first, loadNumber: "LOAD-A" }),
      listRow({ id: second, loadNumber: "LOAD-B" }),
    ]);

    vi.spyOn(Deliveries, "get").mockImplementation(({ path }) =>
      Promise.resolve(
        sdkResult(
          createDeliveryFixture({
            id: path.id,
            loadNumber: path.id === first ? "LOAD-A" : "LOAD-B",
          })
        )
      )
    );
  });

  afterEach(() => vi.restoreAllMocks());

  it("opens a clicked row's load, carrying the list state and no selection", async () => {
    const user = userEvent.setup();

    const { router } = await renderDeliveryRoute({
      initialEntry: "/deliveries?search=LOAD&status=active",
    });

    await user.click(await rowFor("LOAD-A"));

    await waitFor(() =>
      expect(router.state.location.pathname).toBe(`/deliveries/${first}`)
    );

    expect(router.state.location.search).toMatchObject({
      search: "LOAD",
      status: "active",
    });

    expect(router.state.location.search.peek).toBeUndefined();
  });

  it("selects a load on the map layout in the URL, and back restores the last one", async () => {
    const user = userEvent.setup();

    const { router } = await renderDeliveryRoute({
      initialEntry: "/deliveries?layout=map&search=LOAD",
    });

    await user.click(await screen.findByText("LOAD-A"));

    await waitFor(() =>
      expect(router.state.location.search).toMatchObject({
        layout: "map",
        peek: first,
        search: "LOAD",
      })
    );

    await user.click(screen.getByText("LOAD-B"));

    await waitFor(() =>
      expect(router.state.location.search).toMatchObject({ peek: second })
    );

    await expect(
      screen.findByRole("article", { name: "Load LOAD-B" })
    ).resolves.toBeInTheDocument();

    router.history.back();

    await waitFor(() =>
      expect(router.state.location.search).toMatchObject({ peek: first })
    );

    expect(Deliveries.list).toHaveBeenCalledOnce();
  });

  it("drops the selection when the board returns to the list", async () => {
    const user = userEvent.setup();

    const { router } = await renderDeliveryRoute({
      initialEntry: `/deliveries?layout=map&peek=${first}`,
    });

    await screen.findByRole("article", { name: "Load LOAD-A" });
    await user.click(screen.getByRole("button", { name: "List" }));

    await waitFor(() =>
      expect(router.state.location.search.layout).toBeUndefined()
    );

    expect(router.state.location.search.peek).toBeUndefined();
  });

  it("offers the selected load's allowed actions in ⌘K, and only those", async () => {
    const user = userEvent.setup();

    mockList([
      listRow({
        allowedActions: ["record_stop_progress"],
        id: first,
        loadNumber: "LOAD-A",
      }),
      listRow({ allowedActions: [], id: second, loadNumber: "LOAD-B" }),
    ]);

    await renderDeliveryRoute({
      initialEntry: `/deliveries?layout=map&peek=${first}`,
    });

    await screen.findByRole("article", { name: "Load LOAD-A" });

    await user.keyboard("{Meta>}k{/Meta}");

    await expect(
      screen.findByRole("option", { name: /Record arrival · LOAD-A/u })
    ).resolves.toBeInTheDocument();

    await user.keyboard("{Escape}");

    await user.click(screen.getByText("LOAD-B"));
    await screen.findByRole("article", { name: "Load LOAD-B" });
    await user.keyboard("{Meta>}k{/Meta}");
    await screen.findByRole("option", { name: /New load/u });

    expect(
      screen.queryByRole("option", { name: /Record arrival/u })
    ).not.toBeInTheDocument();
  });
});

describe("the dispatch board's rows", () => {
  beforeEach(() => {
    vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  });

  afterEach(() => vi.restoreAllMocks());

  it("lists Needs attention as a queue under its reasons, most urgent first", async () => {
    mockList([
      listRow({
        attentionReasons: [
          { kind: "unread_messages" },
          { kind: "late", minutesLate: 20 },
        ],
        id: first,
        loadNumber: "LOAD-A",
      }),
      listRow({
        attentionReasons: [{ kind: "unread_messages" }],
        id: second,
        loadNumber: "LOAD-B",
      }),
    ]);

    await renderDeliveryRoute({ initialEntry: "/deliveries?status=attention" });
    await rowFor("LOAD-A");

    // A load with several reasons is listed once, under the worst of them.
    expect(
      screen.getAllByRole("row").map((row) => row.textContent ?? "")
    ).toStrictEqual([
      expect.any(String),
      "Late 1",
      expect.stringContaining("LOAD-A"),
      "Messages 1",
      expect.stringContaining("LOAD-B"),
    ]);
  });

  it("names a roster driver who has not replied yet, with their initials", async () => {
    mockList([
      listRow({
        currentRequest: {
          driverName: null,
          driverPhone: null,
          email: "maya.patel@example.test",
          expired: false,
          id: "request-1",
          rosterDriverName: "Maya Patel",
          state: "pending",
        },
        id: first,
        loadNumber: "LOAD-A",
        rosterDriver: { archivedAt: null, id: second, name: "Maya Patel" },
        status: "awaiting_driver",
        truckNumber: "214",
      }),
    ]);

    await renderDeliveryRoute({ initialEntry: "/deliveries" });
    const row = await rowFor("LOAD-A");

    expect(row).toHaveTextContent("MPMaya PatelAwaiting reply");
    expect(row).not.toHaveTextContent("maya.patel@example.test");
  });

  it("names a request sent by email when the email is on the roster", async () => {
    mockList([
      listRow({
        currentRequest: {
          driverName: null,
          driverPhone: null,
          email: "daniel.carter@example.test",
          expired: false,
          id: "request-1",
          rosterDriverName: "Daniel Carter",
          state: "pending",
        },
        id: first,
        loadNumber: "LOAD-A",
        status: "awaiting_driver",
      }),
      listRow({
        currentRequest: {
          driverName: null,
          driverPhone: null,
          email: "outside@example.test",
          expired: false,
          id: "request-2",
          rosterDriverName: null,
          state: "pending",
        },
        id: second,
        loadNumber: "LOAD-B",
        status: "awaiting_driver",
      }),
    ]);

    await renderDeliveryRoute({ initialEntry: "/deliveries" });

    await expect(rowFor("LOAD-A")).resolves.toHaveTextContent(
      "DCDaniel CarterAwaiting reply"
    );

    // Nobody on the roster has this email, so the email is all there is.
    await expect(rowFor("LOAD-B")).resolves.toHaveTextContent(
      "outside@example.test"
    );
  });
});
