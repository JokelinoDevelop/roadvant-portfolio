// oxlint-disable eslint/no-await-in-loop -- HTTP assertions intentionally run one request at a time against one app.
import { randomUUID } from "node:crypto";

import type { INestApplication } from "@nestjs/common";
import { and, eq } from "drizzle-orm";
import request from "supertest";
import type { Test } from "supertest";
import { z } from "zod";

import {
  memberCustomerAccess,
  notifications,
  teamMembers,
  users,
} from "@/core/database/schemas";

import { db } from "../../helpers/test-database";
import { createAdminOrganization } from "../helpers/admin-organization";
import { createE2eApp } from "../helpers/app-harness";
import { signUpAsRegularUser } from "../helpers/auth-helper";
import { createE2eCustomer } from "../helpers/customer";
import { createMemberSession } from "../helpers/organization-member";
import { resetE2eState } from "../helpers/reset-state";

const idSchema = z.object({ id: z.string() });

type RequestBody = Parameters<Test["send"]>[0];

const stops = [
  {
    type: "pickup",
    locationName: "Origin",
    street: "1 Main",
    city: "Skopje",
    country: "MK",
    timeZone: "Europe/Skopje",
  },
  {
    type: "dropoff",
    locationName: "Destination",
    street: "2 Main",
    city: "Ohrid",
    country: "MK",
    timeZone: "Europe/Skopje",
  },
];

type Member = Awaited<ReturnType<typeof createMemberSession>>;

/**
 * Every member-facing route that names a delivery or a customer, with a body
 * that would pass validation where one is needed. The scope check runs before
 * validation, so a hidden record is a 404 whatever the body.
 */
function recordRoutes(deliveryId: string, customerId: string) {
  const stopId = randomUUID();
  const childId = randomUUID();

  return [
    ["get", `/api/v1/deliveries/${deliveryId}`],
    ["patch", `/api/v1/deliveries/${deliveryId}`, { notes: "x" }],
    [
      "post",
      `/api/v1/deliveries/${deliveryId}/duplicate`,
      { loadNumber: "COPY-1" },
    ],
    ["post", `/api/v1/deliveries/${deliveryId}/complete`],
    ["post", `/api/v1/deliveries/${deliveryId}/cancel`],
    ["put", `/api/v1/deliveries/${deliveryId}/stops`, { stops }],
    ["post", `/api/v1/deliveries/${deliveryId}/stops`, stops[1]],
    [
      "patch",
      `/api/v1/deliveries/${deliveryId}/stops/${stopId}`,
      { notes: "x" },
    ],
    ["delete", `/api/v1/deliveries/${deliveryId}/stops/${stopId}`],
    [
      "post",
      `/api/v1/deliveries/${deliveryId}/stops/${stopId}/move`,
      { position: 0 },
    ],
    [
      "put",
      `/api/v1/deliveries/${deliveryId}/stops/${stopId}/milestones/arrived`,
      {},
    ],
    [
      "post",
      `/api/v1/deliveries/${deliveryId}/stops/${stopId}/warnings/dismiss`,
      {},
    ],
    ["get", `/api/v1/deliveries/${deliveryId}/accessorials`],
    [
      "post",
      `/api/v1/deliveries/${deliveryId}/accessorials/${childId}/approve`,
    ],
    ["get", `/api/v1/deliveries/${deliveryId}/activity`],
    ["post", `/api/v1/deliveries/${deliveryId}/check-ins`, {}],
    ["get", `/api/v1/deliveries/${deliveryId}/documents`],
    [
      "get",
      `/api/v1/deliveries/${deliveryId}/documents/${childId}/download-url`,
    ],
    [
      "post",
      `/api/v1/deliveries/${deliveryId}/requests`,
      { email: "d@x.test" },
    ],
    ["post", `/api/v1/deliveries/${deliveryId}/requests/${childId}/revoke`],
    ["get", `/api/v1/deliveries/${deliveryId}/stop-visits`],
    ["get", `/api/v1/deliveries/${deliveryId}/messages`],
    ["post", `/api/v1/deliveries/${deliveryId}/messages`, { body: "hi" }],
    [
      "post",
      `/api/v1/deliveries/${deliveryId}/messages/read`,
      { messageId: childId },
    ],
    ["get", `/api/v1/deliveries/${deliveryId}/proof`],
    ["get", `/api/v1/deliveries/${deliveryId}/tracking-sessions`],
    ["get", `/api/v1/deliveries/${deliveryId}/tracking-points`],
    ["get", `/api/v1/deliveries/${deliveryId}/trip-summary`],
    ["get", `/api/v1/deliveries/${deliveryId}/tracking-links`],
    ["post", `/api/v1/deliveries/${deliveryId}/tracking-links`, { label: "x" }],
    ["get", `/api/v1/customers/${customerId}`],
    ["patch", `/api/v1/customers/${customerId}`, { name: "x" }],
    ["get", `/api/v1/customers/${customerId}/performance`],
    ["post", `/api/v1/customers/${customerId}/archive`],
    ["post", `/api/v1/customers/${customerId}/unarchive`],
    ["get", `/api/v1/customers/${customerId}/contacts`],
    ["get", `/api/v1/customers/${customerId}/locations`],
  ] as const;
}

describe("customer scope isolation", () => {
  let app: INestApplication;
  let ownerCookie: string;
  let organizationId: string;

  let north: { teamId: string; customerId: string; deliveryId: string };
  let south: { teamId: string; customerId: string; deliveryId: string };
  let unassignedCustomerId: string;

  let brokerN: Member;
  let brokerS: Member;
  let brokerZ: Member;
  let brokerA: Member;
  let dispatcherD: Member;
  let dispatcherT: Member;
  let accountingC: Member;
  let manager: Member;

  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createE2eApp();
  });

  afterAll(async () => {
    await app.close();
  });

  function post(cookie: string, path: string, body: RequestBody = {}) {
    return http().post(path).set("Cookie", cookie).send(body);
  }

  function put(cookie: string, path: string, body: RequestBody = {}) {
    return http().put(path).set("Cookie", cookie).send(body);
  }

  function call(
    method: "get" | "post" | "put" | "patch" | "delete",
    cookie: string,
    path: string,
    body: RequestBody = {}
  ) {
    const agent = http();

    return agent[method](path).set("Cookie", cookie).send(body);
  }

  async function createDesk(name: string, loadNumber: string) {
    const team = await post(ownerCookie, "/api/v1/teams", { name });
    const teamId = idSchema.parse(team.body).id;

    const customer = await createE2eCustomer(
      app,
      ownerCookie,
      `${name} customer`
    );

    await put(
      ownerCookie,
      `/api/v1/teams/${teamId}/customers/${customer.id}`
    ).then((response) => expect(response.status).toBe(204));

    const delivery = await post(ownerCookie, "/api/v1/deliveries", {
      customerId: customer.id,
      loadNumber,
      stops,
    });

    expect(delivery.status).toBe(201);

    return {
      teamId,
      customerId: customer.id,
      deliveryId: idSchema.parse(delivery.body).id,
    };
  }

  async function member(
    role: Parameters<typeof createMemberSession>[2],
    access: "all" | "teams" | "none",
    teamIds: string[]
  ) {
    const session = await createMemberSession(
      app,
      organizationId,
      role,
      `${role}-${randomUUID()}@isolation.test`,
      access
    );

    for (const teamId of teamIds) {
      const response = await put(
        ownerCookie,
        `/api/v1/teams/${teamId}/members/${session.userId}`
      );

      expect(response.status).toBe(204);
    }

    return session;
  }

  async function visibleLoads(cookie: string) {
    const response = await http()
      .get("/api/v1/deliveries?pageSize=100")
      .set("Cookie", cookie)
      .expect(200);

    return response.body.data
      .map((row: { loadNumber: string }) => row.loadNumber)
      .toSorted();
  }

  async function visibleCustomers(cookie: string) {
    const response = await http()
      .get("/api/v1/customers?pageSize=100")
      .set("Cookie", cookie)
      .expect(200);

    return response.body.data
      .map((row: { name: string }) => row.name)
      .toSorted();
  }

  beforeEach(async () => {
    await resetE2eState(app);

    ({ ownerCookie, organizationId } = await createAdminOrganization(
      app,
      "isolation"
    ));

    north = await createDesk("North", "N-1");
    south = await createDesk("South", "S-1");

    const unassigned = await createE2eCustomer(
      app,
      ownerCookie,
      "Unassigned customer"
    );

    unassignedCustomerId = unassigned.id;

    brokerN = await member("broker", "teams", [north.teamId]);
    brokerS = await member("broker", "teams", [south.teamId]);
    brokerZ = await member("broker", "teams", []);
    brokerA = await member("broker", "all", [north.teamId]);
    dispatcherD = await member("dispatcher", "all", []);
    dispatcherT = await member("dispatcher", "teams", [south.teamId]);
    accountingC = await member("accounting", "teams", [north.teamId]);
    manager = await member("manager", "none", [south.teamId]);
  });

  it("answers every route for another team's delivery or customer exactly like an unknown id", async () => {
    const hidden = recordRoutes(south.deliveryId, south.customerId);
    const unknown = recordRoutes(randomUUID(), randomUUID());

    for (const [index, [method, path, body]] of hidden.entries()) {
      const response = await call(method, brokerN.cookie, path, body);

      const [, unknownPath, unknownBody] = unknown[index] ?? [];

      const unknownResponse = await call(
        method,
        brokerN.cookie,
        unknownPath ?? "",
        unknownBody
      );

      expect({
        route: `${method} ${path}`,
        status: response.status,
      }).toStrictEqual({
        route: `${method} ${path}`,
        status: 404,
      });

      expect(response.body.message).toBe(unknownResponse.body.message);
    }

    // Nothing was written: South's load is still open with its original notes.
    const southLoad = await http()
      .get(`/api/v1/deliveries/${south.deliveryId}`)
      .set("Cookie", ownerCookie)
      .expect(200);

    expect(southLoad.body).toMatchObject({ status: "draft", notes: null });
  });

  it("serves the viewer's own team's records", async () => {
    for (const [method, path] of recordRoutes(
      north.deliveryId,
      north.customerId
    )) {
      if (method !== "get" || path.includes("download-url")) {
        continue;
      }

      const response = await http().get(path).set("Cookie", brokerN.cookie);

      expect({ path, status: response.status }).toStrictEqual({
        path,
        status: 200,
      });
    }
  });

  it("lists, counts and searches only the viewer's customers and loads", async () => {
    expect(await visibleLoads(brokerN.cookie)).toStrictEqual(["N-1"]);

    expect(await visibleCustomers(brokerN.cookie)).toStrictEqual([
      "North customer",
    ]);

    const page = await http()
      .get("/api/v1/deliveries?pageSize=100")
      .set("Cookie", brokerN.cookie)
      .expect(200);

    const statusCounts = z
      .record(z.string(), z.number())
      .parse(page.body.meta.statusCounts);

    const statusTotal = Object.values(statusCounts).reduce(
      (sum, count) => sum + count,
      0
    );

    expect(statusTotal).toBe(1);

    const search = await http()
      .get("/api/v1/deliveries?search=S-1")
      .set("Cookie", brokerN.cookie)
      .expect(200);

    expect(search.body.data).toStrictEqual([]);

    await http()
      .get("/api/v1/deliveries/live-positions")
      .set("Cookie", brokerN.cookie)
      .expect(200);

    const teams = await http()
      .get("/api/v1/teams")
      .set("Cookie", brokerN.cookie)
      .expect(200);

    expect(
      teams.body.data.map((team: { name: string; customerCount: number }) => [
        team.name,
        team.customerCount,
      ])
    ).toStrictEqual([
      ["North", 1],
      ["South", 0],
    ]);
  });

  it("shows a Team customers member on no team nothing, and lets them create nothing", async () => {
    expect(await visibleLoads(brokerZ.cookie)).toStrictEqual([]);
    expect(await visibleCustomers(brokerZ.cookie)).toStrictEqual([]);

    await http()
      .get(`/api/v1/deliveries/${north.deliveryId}`)
      .set("Cookie", brokerZ.cookie)
      .expect(404);

    await post(brokerZ.cookie, "/api/v1/customers", { name: "New" }).then(
      (response) => expect(response.status).toBe(403)
    );
  });

  it("applies each member's own access, never their teams alone", async () => {
    const everything = ["N-1", "S-1"];

    expect(await visibleLoads(brokerA.cookie)).toStrictEqual(everything);
    expect(await visibleLoads(dispatcherD.cookie)).toStrictEqual(everything);
    expect(await visibleLoads(manager.cookie)).toStrictEqual(everything);
    expect(await visibleLoads(ownerCookie)).toStrictEqual(everything);
    expect(await visibleLoads(dispatcherT.cookie)).toStrictEqual(["S-1"]);
    expect(await visibleLoads(accountingC.cookie)).toStrictEqual(["N-1"]);
    expect(await visibleLoads(brokerS.cookie)).toStrictEqual(["S-1"]);

    expect(await visibleCustomers(dispatcherD.cookie)).toContain(
      "Unassigned customer"
    );

    expect(await visibleCustomers(brokerA.cookie)).toContain(
      "Unassigned customer"
    );

    expect(await visibleCustomers(brokerS.cookie)).not.toContain(
      "Unassigned customer"
    );
  });

  it("keeps bookings inside the creator's scope", async () => {
    await post(brokerN.cookie, "/api/v1/deliveries", {
      customerId: south.customerId,
      loadNumber: "N-2",
      stops,
    }).then((response) => expect(response.status).toBe(404));

    await http()
      .patch(`/api/v1/deliveries/${north.deliveryId}`)
      .set("Cookie", brokerN.cookie)
      .send({ customerId: unassignedCustomerId })
      .expect(404);

    const created = await post(brokerN.cookie, "/api/v1/customers", {
      name: "Booked by N",
    });

    expect(created.status).toBe(201);

    expect(created.body.teams).toStrictEqual([
      { id: north.teamId, name: "North" },
    ]);

    // A Team customers member on two teams must choose.
    const twoTeams = await member("broker", "teams", [
      north.teamId,
      south.teamId,
    ]);

    await post(twoTeams.cookie, "/api/v1/customers", { name: "Unplaced" }).then(
      (response) => expect(response.status).toBe(400)
    );

    await post(twoTeams.cookie, "/api/v1/customers", {
      name: "Placed",
      teamIds: [south.teamId],
    }).then((response) => expect(response.status).toBe(201));
  });

  it("applies removals and access changes on the next request", async () => {
    await http()
      .delete(`/api/v1/teams/${north.teamId}/customers/${north.customerId}`)
      .set("Cookie", ownerCookie)
      .expect(204);

    await http()
      .get(`/api/v1/deliveries/${north.deliveryId}`)
      .set("Cookie", brokerN.cookie)
      .expect(404);

    await http()
      .get(`/api/v1/customers/${north.customerId}`)
      .set("Cookie", brokerN.cookie)
      .expect(404);

    await put(
      ownerCookie,
      `/api/v1/teams/${north.teamId}/customers/${north.customerId}`
    );

    await http()
      .delete(`/api/v1/teams/${north.teamId}/members/${brokerN.userId}`)
      .set("Cookie", ownerCookie)
      .expect(204);

    await http()
      .get(`/api/v1/deliveries/${north.deliveryId}`)
      .set("Cookie", brokerN.cookie)
      .expect(404);

    await put(
      ownerCookie,
      `/api/v1/organizations/members/${brokerA.userId}/customer-access`,
      { access: "teams" }
    );

    expect(await visibleLoads(brokerA.cookie)).toStrictEqual(["N-1"]);

    await put(
      ownerCookie,
      `/api/v1/organizations/members/${brokerZ.userId}/customer-access`,
      { access: "all" }
    );

    expect(await visibleLoads(brokerZ.cookie)).toStrictEqual(["N-1", "S-1"]);

    await http()
      .delete(`/api/v1/organizations/members/${brokerS.memberId}`)
      .set("Cookie", ownerCookie)
      .expect(200);

    const leftover = await db
      .select({ userId: teamMembers.userId })
      .from(teamMembers)
      .where(eq(teamMembers.userId, brokerS.userId));

    const leftoverAccess = await db
      .select({ userId: memberCustomerAccess.userId })
      .from(memberCustomerAccess)
      .where(eq(memberCustomerAccess.userId, brokerS.userId));

    expect([leftover, leftoverAccess]).toStrictEqual([[], []]);
  });

  it("hides notifications about loads the reader can no longer see", async () => {
    const [southNotice] = await db
      .insert(notifications)
      .values({
        organizationId,
        recipientUserId: brokerN.userId,
        kind: "delivery_completed",
        deliveryId: south.deliveryId,
        payload: { loadNumber: "S-1" },
        dedupeKey: `isolation:${randomUUID()}`,
      })
      .returning({ id: notifications.id });

    const list = await http()
      .get("/api/v1/notifications")
      .set("Cookie", brokerN.cookie)
      .expect(200);

    expect(list.body.data).toStrictEqual([]);

    await http()
      .get("/api/v1/notifications/unread-count")
      .set("Cookie", brokerN.cookie)
      .expect(200, { count: 0 });

    await http()
      .post(`/api/v1/notifications/${southNotice?.id}/read`)
      .set("Cookie", brokerN.cookie)
      .expect(404);

    const stillUnread = await db
      .select({ readAt: notifications.readAt })
      .from(notifications)
      .where(and(eq(notifications.recipientUserId, brokerN.userId)));

    expect(stillUnread).toStrictEqual([{ readAt: null }]);
  });

  it("never points the setup guide at a hidden load", async () => {
    // South's load is the newest in the organization.
    const guide = await http()
      .get("/api/v1/organizations/setup-guide")
      .set("Cookie", brokerN.cookie)
      .expect(200);

    expect(guide.body.latestDeliveryId).toBe(north.deliveryId);

    const empty = await http()
      .get("/api/v1/organizations/setup-guide")
      .set("Cookie", brokerZ.cookie)
      .expect(200);

    expect(empty.body).toMatchObject({
      hasCustomer: false,
      hasDelivery: false,
      latestDeliveryId: null,
    });
  });

  it("keeps another organization's records out of reach", async () => {
    await signUpAsRegularUser(app, "owner@isolation-other.test");

    const [otherOwner] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, "owner@isolation-other.test"));

    const other = await post(ownerCookie, "/api/v1/organizations", {
      name: "Other",
      slug: "isolation-other",
      userId: otherOwner?.id,
    });

    const otherId = idSchema.parse(other.body).id;

    const otherManager = await createMemberSession(
      app,
      otherId,
      "manager",
      "manager@isolation-other.test"
    );

    const otherCustomer = await createE2eCustomer(
      app,
      otherManager.cookie,
      "Theirs"
    );

    const otherDelivery = await post(
      otherManager.cookie,
      "/api/v1/deliveries",
      {
        customerId: otherCustomer.id,
        loadNumber: "O-1",
        stops,
      }
    );

    await http()
      .get(`/api/v1/deliveries/${idSchema.parse(otherDelivery.body).id}`)
      .set("Cookie", brokerA.cookie)
      .expect(404);

    await http()
      .get(`/api/v1/teams/${north.teamId}`)
      .set("Cookie", otherManager.cookie)
      .expect(404);
  });
});
