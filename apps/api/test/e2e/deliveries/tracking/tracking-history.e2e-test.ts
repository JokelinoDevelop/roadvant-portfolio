import { randomUUID } from "node:crypto";

import { AuthService } from "@thallesp/nestjs-better-auth";
import request from "supertest";
import { vi } from "vitest";
import { z } from "zod";

import type { Auth } from "@/auth/auth.config";

import { signUpAsRegularUser } from "../../helpers/auth-helper";
import { createDeliveriesHarness } from "../../helpers/deliveries-harness";
import {
  createForeignOrganizationDelivery,
  createHistoryDriver,
  createHistorySession as createSession,
  historyStartedAt as startedAt,
  insertPoints,
  minutesAfterStart,
} from "./history-fixtures";

type PermissionResponse = Awaited<
  ReturnType<AuthService<Auth>["api"]["hasPermission"]>
>;

const pageSchema = z.object({
  data: z.array(
    z.object({
      id: z.uuid(),
      sessionId: z.uuid(),
      sequence: z.number(),
      capturedAt: z.string(),
    })
  ),
  nextCursor: z.string().nullable(),
});

describe("broker tracking history (e2e)", () => {
  let harness: Awaited<ReturnType<typeof createDeliveriesHarness>>;

  beforeAll(async () => {
    harness = await createDeliveriesHarness();
  });

  beforeEach(async () => {
    await harness.reset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await harness.app.close();
  });

  function createDriver(name: string) {
    return createHistoryDriver(harness.app, name);
  }

  function getSessions(deliveryId: string, cookie = harness.brokerCookie) {
    return request(harness.app.getHttpServer())
      .get(`/api/v1/deliveries/${deliveryId}/tracking-sessions`)
      .set("Cookie", cookie);
  }

  function getPoints(
    deliveryId: string,
    query: Record<string, string | number> = {},
    cookie = harness.brokerCookie
  ) {
    return request(harness.app.getHttpServer())
      .get(`/api/v1/deliveries/${deliveryId}/tracking-points`)
      .query(query)
      .set("Cookie", cookie);
  }

  /** Follows nextCursor until the end, as one client pagination pass would. */
  async function readAllPages(
    deliveryId: string,
    query: Record<string, string | number>,
    cursor?: string
  ): Promise<z.infer<typeof pageSchema>[]> {
    const pageQuery = { ...query };

    if (cursor) {
      pageQuery.cursor = cursor;
    }

    const response = await getPoints(deliveryId, pageQuery).expect(200);
    const page = pageSchema.parse(response.body);

    if (!page.nextCursor) {
      return [page];
    }

    return [page, ...(await readAllPages(deliveryId, query, page.nextCursor))];
  }

  async function readPage(
    deliveryId: string,
    query: Record<string, string | number> = {}
  ) {
    const response = await getPoints(deliveryId, query).expect(200);

    return pageSchema.parse(response.body);
  }

  it("lists allow-listed session summaries, including empty and previous-driver sessions", async () => {
    const delivery = await harness.createDelivery("HISTORY-SESSIONS");
    const firstDriver = await createDriver("First Driver");
    const replacement = await createDriver("Replacement Driver");
    const first = await createSession(delivery.id, firstDriver);

    const empty = await createSession(delivery.id, replacement, {
      serverStartedAt: minutesAfterStart(90),
      clientStartedAt: minutesAfterStart(90),
      endedAt: null,
      endReason: null,
    });

    await insertPoints(first.id, [{ sequence: 0, capturedAt: startedAt }]);

    const response = await getSessions(delivery.id).expect(200);

    expect(response.body).toStrictEqual({
      data: [
        {
          id: first.id,
          requestId: first.requestId,
          driver: {
            id: firstDriver.id,
            name: "First Driver",
            email: firstDriver.email,
          },
          startedAt: startedAt.toISOString(),
          endedAt: minutesAfterStart(60).toISOString(),
          endReason: "driver_stop",
        },
        {
          id: empty.id,
          requestId: empty.requestId,
          driver: {
            id: replacement.id,
            name: "Replacement Driver",
            email: replacement.email,
          },
          startedAt: minutesAfterStart(90).toISOString(),
          endedAt: null,
          endReason: null,
        },
      ],
    });

    await getPoints(delivery.id, { sessionId: empty.id })
      .expect(200)
      .expect({ data: [], nextCursor: null });
  });

  it("pages equal capture times by point id without duplicates or gaps", async () => {
    const delivery = await harness.createDelivery("HISTORY-PAGES");
    const driver = await createDriver("Paging Driver");
    const session = await createSession(delivery.id, driver);

    // Point ids deliberately sort opposite to sequence for the tied timestamp.
    await insertPoints(session.id, [
      {
        sequence: 0,
        capturedAt: minutesAfterStart(1),
        id: "ffffffff-0000-4000-8000-000000000000",
      },
      {
        sequence: 1,
        capturedAt: minutesAfterStart(1),
        id: "00000000-0000-4000-8000-000000000001",
      },
      {
        sequence: 2,
        capturedAt: minutesAfterStart(1),
        id: "80000000-0000-4000-8000-000000000000",
      },
      { sequence: 3, capturedAt: minutesAfterStart(0) },
      { sequence: 4, capturedAt: minutesAfterStart(2) },
    ]);

    const pages = await readAllPages(delivery.id, { limit: 2 });

    expect(pages.map((page) => page.data.length)).toStrictEqual([2, 2, 1]);
    expect(pages.at(-1)?.nextCursor).toBeNull();

    expect(
      pages.flatMap((page) => page.data.map((point) => point.sequence))
    ).toStrictEqual([3, 1, 2, 0, 4]);
  });

  it("rejects out-of-range limits and malformed cursors", async () => {
    const delivery = await harness.createDelivery("HISTORY-BOUNDS");
    const driver = await createDriver("Bounds Driver");
    const session = await createSession(delivery.id, driver);

    await insertPoints(
      session.id,
      Array.from({ length: 501 }, (_, sequence) => ({
        sequence,
        capturedAt: new Date(startedAt.getTime() + sequence * 1000),
      }))
    );

    const defaultPage = await readPage(delivery.id);

    expect(defaultPage.data).toHaveLength(500);
    expect(defaultPage.nextCursor).toEqual(expect.any(String));

    const finalPage = await readPage(delivery.id, {
      cursor: defaultPage.nextCursor ?? "",
    });

    expect(finalPage.data.map((point) => point.sequence)).toStrictEqual([500]);
    expect(finalPage.nextCursor).toBeNull();

    await getPoints(delivery.id, { limit: 0 }).expect(400);
    await getPoints(delivery.id, { limit: 501 }).expect(400);
    await getPoints(delivery.id, { cursor: "not-a-cursor" }).expect(400);

    await getPoints(delivery.id, {
      cursor: Buffer.from(
        JSON.stringify({ capturedAt: "yesterday", id: "x" })
      ).toString("base64url"),
    }).expect(400);
  });

  it("continues after delayed uploads and includes older captures after restarting", async () => {
    const delivery = await harness.createDelivery("HISTORY-DELAYED");
    const driver = await createDriver("Delayed Driver");
    const session = await createSession(delivery.id, driver);

    await insertPoints(session.id, [
      { sequence: 0, capturedAt: minutesAfterStart(0) },
      { sequence: 2, capturedAt: minutesAfterStart(2) },
      { sequence: 4, capturedAt: minutesAfterStart(4) },
    ]);

    const firstPage = await readPage(delivery.id, { limit: 2 });

    expect(firstPage.data.map((point) => point.sequence)).toStrictEqual([0, 2]);

    await insertPoints(session.id, [
      { sequence: 1, capturedAt: minutesAfterStart(1) },
      { sequence: 5, capturedAt: minutesAfterStart(5) },
    ]);

    const secondPage = await readPage(delivery.id, {
      limit: 2,
      cursor: firstPage.nextCursor ?? "",
    });

    expect(secondPage.data.map((point) => point.sequence)).toStrictEqual([
      4, 5,
    ]);

    const restarted = await readAllPages(delivery.id, { limit: 2 });

    expect(
      restarted.flatMap((page) => page.data.map((point) => point.sequence))
    ).toStrictEqual([0, 1, 2, 4, 5]);
  });

  it("scopes points to the requested session and hides captures after the effective cutoff", async () => {
    const delivery = await harness.createDelivery("HISTORY-SCOPE");
    const driver = await createDriver("Scoped Driver");
    const replacement = await createDriver("Second Driver");
    const serverEndDriver = await createDriver("Server End Driver");

    // The device clock runs one hour behind the server. The local stop at
    // device minute -58 normalizes to server minute 2, so it tightens the
    // cutoff after minute 3 was uploaded.
    const stopped = await createSession(delivery.id, driver, {
      clientStartedAt: minutesAfterStart(-60),
      clientStoppedAt: minutesAfterStart(-60 + 2),
    });

    const later = await createSession(delivery.id, replacement, {
      serverStartedAt: minutesAfterStart(10),
      clientStartedAt: minutesAfterStart(10),
      endedAt: null,
      endReason: null,
    });

    // No local stop: the server end at minute 22 is the only cutoff.
    const serverEnded = await createSession(delivery.id, serverEndDriver, {
      serverStartedAt: minutesAfterStart(20),
      clientStartedAt: minutesAfterStart(20),
      clientStoppedAt: null,
      endedAt: minutesAfterStart(22),
      endReason: "broker_action",
    });

    await insertPoints(stopped.id, [
      { sequence: 0, capturedAt: minutesAfterStart(1) },
      { sequence: 1, capturedAt: minutesAfterStart(2) },
      { sequence: 2, capturedAt: minutesAfterStart(3) },
    ]);

    await insertPoints(later.id, [
      { sequence: 0, capturedAt: minutesAfterStart(11) },
    ]);

    await insertPoints(serverEnded.id, [
      { sequence: 0, capturedAt: minutesAfterStart(21) },
      { sequence: 1, capturedAt: minutesAfterStart(23) },
    ]);

    const scoped = await readPage(delivery.id, { sessionId: stopped.id });

    expect(scoped.data.map((point) => point.sequence)).toStrictEqual([0, 1]);

    expect(new Set(scoped.data.map((point) => point.sessionId))).toStrictEqual(
      new Set([stopped.id])
    );

    const serverEndedScoped = await readPage(delivery.id, {
      sessionId: serverEnded.id,
    });

    expect(serverEndedScoped.data.map((point) => point.sequence)).toStrictEqual(
      [0]
    );

    const all = await readPage(delivery.id);

    expect(
      all.data.map((point) => [point.sessionId, point.sequence])
    ).toStrictEqual([
      [stopped.id, 0],
      [stopped.id, 1],
      [later.id, 0],
      [serverEnded.id, 0],
    ]);
  });

  it("does not disclose sessions from another delivery or organization", async () => {
    const { foreignDeliveryId, ownDeliveryId } =
      await createForeignOrganizationDelivery(harness);

    const otherDelivery = await harness.createDelivery("HISTORY-OTHER");
    const driver = await createDriver("Foreign Pair Driver");
    const foreignDriver = await createDriver("Foreign Org Driver");
    const otherSession = await createSession(otherDelivery.id, driver);

    const foreignSession = await createSession(
      foreignDeliveryId,
      foreignDriver
    );

    await insertPoints(foreignSession.id, [
      { sequence: 0, capturedAt: startedAt },
    ]);

    await getSessions(foreignDeliveryId).expect(404);
    await getPoints(foreignDeliveryId).expect(404);

    await getPoints(ownDeliveryId, { sessionId: otherSession.id }).expect(404);

    await getPoints(ownDeliveryId, { sessionId: foreignSession.id }).expect(
      404
    );

    await getPoints(ownDeliveryId, { sessionId: "not-a-uuid" }).expect(400);

    await getSessions(ownDeliveryId).expect(200).expect({ data: [] });
  });

  it("requires organization membership and delivery read permission", async () => {
    const delivery = await harness.createDelivery("HISTORY-PERMISSION");

    const outsiderCookie = await signUpAsRegularUser(
      harness.app,
      `${randomUUID()}@outsider.test`
    );

    await getSessions(delivery.id, outsiderCookie).expect(403);
    await getPoints(delivery.id, {}, outsiderCookie).expect(403);

    const authService = harness.app.get<AuthService<Auth>>(AuthService);

    const originalHasPermission = authService.api.hasPermission.bind(
      authService.api
    );

    vi.spyOn(authService.api, "hasPermission").mockImplementation((input) => {
      if (input?.body.permissions.delivery?.includes("read")) {
        // SAFETY: The test controls only success and supplies the endpoint's null error result.
        return Promise.resolve({
          error: null,
          success: false,
        } as PermissionResponse);
      }

      return originalHasPermission(input);
    });

    await getSessions(delivery.id).expect(403);
    await getPoints(delivery.id).expect(403);
    vi.restoreAllMocks();
  });
});
