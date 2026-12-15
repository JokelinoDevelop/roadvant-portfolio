// oxlint-disable eslint/no-await-in-loop -- HTTP assertions intentionally run one request at a time.
import type { INestApplication } from "@nestjs/common";
import { eq } from "drizzle-orm";
import request from "supertest";
import { z } from "zod";

import { deliveries, users } from "@/core/database/schemas";

import { db } from "../../helpers/test-database";
import { createAdminOrganization } from "../helpers/admin-organization";
import { createE2eApp } from "../helpers/app-harness";
import { signUpAsRegularUser } from "../helpers/auth-helper";
import { createE2eCustomer } from "../helpers/customer";
import { createMemberSession } from "../helpers/organization-member";
import { resetE2eState } from "../helpers/reset-state";

const idSchema = z.object({ id: z.string() });

describe("teams HTTP contract", () => {
  let app: INestApplication;
  let ownerCookie: string;
  let organizationId: string;

  beforeAll(async () => {
    app = await createE2eApp();
  });

  beforeEach(async () => {
    await resetE2eState(app);

    ({ ownerCookie, organizationId } = await createAdminOrganization(
      app,
      "teams"
    ));
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  /** A second organization owned by someone else, so the owner session stays on the first. */
  async function createOtherOrganization() {
    await signUpAsRegularUser(app, "owner@teams-other.test");

    const [otherOwner] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, "owner@teams-other.test"));

    const response = await http()
      .post("/api/v1/organizations")
      .set("Cookie", ownerCookie)
      .send({ name: "Other", slug: "teams-other", userId: otherOwner?.id })
      .expect(201);

    return idSchema.parse(response.body).id;
  }

  async function createTeam(cookie: string, name: string) {
    const response = await http()
      .post("/api/v1/teams")
      .set("Cookie", cookie)
      .send({ name })
      .expect(201);

    return idSchema.parse(response.body).id;
  }

  it("lets owners manage teams, members, customers and access, and records each change", async () => {
    const broker = await createMemberSession(
      app,
      organizationId,
      "broker",
      "broker@teams.test",
      "teams"
    );

    const customer = await createE2eCustomer(app, ownerCookie, "Acme");
    const teamId = await createTeam(ownerCookie, "East");

    await http()
      .post("/api/v1/teams")
      .set("Cookie", ownerCookie)
      .send({ name: "east" })
      .expect(409);

    await http()
      .put(`/api/v1/teams/${teamId}/members/${broker.userId}`)
      .set("Cookie", ownerCookie)
      .expect(204);

    // Adding again changes nothing and records nothing.
    await http()
      .put(`/api/v1/teams/${teamId}/members/${broker.userId}`)
      .set("Cookie", ownerCookie)
      .expect(204);

    await http()
      .put(`/api/v1/teams/${teamId}/customers/${customer.id}`)
      .set("Cookie", ownerCookie)
      .expect(204);

    await http()
      .patch(`/api/v1/teams/${teamId}`)
      .set("Cookie", ownerCookie)
      .send({ name: "East desk" })
      .expect(200);

    await http()
      .put(`/api/v1/organizations/members/${broker.userId}/customer-access`)
      .set("Cookie", ownerCookie)
      .send({ access: "all" })
      .expect(200, { userId: broker.userId, access: "all" });

    const detail = await http()
      .get(`/api/v1/teams/${teamId}`)
      .set("Cookie", broker.cookie)
      .expect(200);

    expect(detail.body).toMatchObject({
      name: "East desk",
      members: [
        expect.objectContaining({
          userId: broker.userId,
          role: "broker",
          customerAccess: "all",
        }),
      ],
    });

    const list = await http()
      .get("/api/v1/teams")
      .set("Cookie", broker.cookie)
      .expect(200);

    expect(list.body.data).toStrictEqual([
      { id: teamId, name: "East desk", memberCount: 1, customerCount: 1 },
    ]);

    const activity = await http()
      .get("/api/v1/teams/activity")
      .set("Cookie", ownerCookie)
      .expect(200);

    expect(
      activity.body.data.map(
        (event: { details: { kind: string } }) => event.details.kind
      )
    ).toStrictEqual(
      expect.arrayContaining([
        "team_created",
        "member_added",
        "customer_assigned",
        "team_renamed",
        "member_access_changed",
      ])
    );

    expect(activity.body.data).toHaveLength(5);

    const customerResponse = await http()
      .get(`/api/v1/customers/${customer.id}`)
      .set("Cookie", ownerCookie)
      .expect(200);

    expect(customerResponse.body.teams).toStrictEqual([
      { id: teamId, name: "East desk" },
    ]);

    const members = await http()
      .get("/api/v1/organizations/members")
      .set("Cookie", ownerCookie)
      .expect(200);

    expect(members.body.data).toStrictEqual(
      expect.arrayContaining([
        expect.objectContaining({
          userId: broker.userId,
          customerAccess: "all",
          teams: [{ id: teamId, name: "East desk" }],
        }),
        expect.objectContaining({ role: "owner", customerAccess: "all" }),
      ])
    );

    await http()
      .delete(`/api/v1/teams/${teamId}`)
      .set("Cookie", ownerCookie)
      .expect(204);

    const afterDelete = await http()
      .get(`/api/v1/customers/${customer.id}`)
      .set("Cookie", ownerCookie)
      .expect(200);

    expect(afterDelete.body.teams).toStrictEqual([]);
  });

  it("replaces a customer's teams and filters customers by team", async () => {
    const north = await createTeam(ownerCookie, "North");
    const south = await createTeam(ownerCookie, "South");
    const acme = await createE2eCustomer(app, ownerCookie, "Acme");
    await createE2eCustomer(app, ownerCookie, "Bolt");

    await http()
      .put(`/api/v1/customers/${acme.id}/teams`)
      .set("Cookie", ownerCookie)
      .send({ teamIds: [north, south] })
      .expect(200);

    const replaced = await http()
      .put(`/api/v1/customers/${acme.id}/teams`)
      .set("Cookie", ownerCookie)
      .send({ teamIds: [south] })
      .expect(200);

    expect(replaced.body.teams).toStrictEqual([{ id: south, name: "South" }]);

    const onSouth = await http()
      .get(`/api/v1/customers?teamId=${south}`)
      .set("Cookie", ownerCookie)
      .expect(200);

    expect(
      onSouth.body.data.map((row: { name: string }) => row.name)
    ).toStrictEqual(["Acme"]);

    const withoutTeam = await http()
      .get("/api/v1/customers?withoutTeam=true")
      .set("Cookie", ownerCookie)
      .expect(200);

    expect(
      withoutTeam.body.data.map((row: { name: string }) => row.name)
    ).toStrictEqual(["Bolt"]);
  });

  it("pages one team's activity without the other teams' events", async () => {
    const east = await createTeam(ownerCookie, "East");
    const west = await createTeam(ownerCookie, "West");

    for (const name of ["East 2", "East 3"]) {
      await http()
        .patch(`/api/v1/teams/${east}`)
        .set("Cookie", ownerCookie)
        .send({ name })
        .expect(200);

      // Between East's events, so a page of the whole log would mix them.
      await http()
        .patch(`/api/v1/teams/${west}`)
        .set("Cookie", ownerCookie)
        .send({ name: `West after ${name}` })
        .expect(200);
    }

    const newest = await http()
      .get(`/api/v1/teams/activity?teamId=${east}&limit=2`)
      .set("Cookie", ownerCookie)
      .expect(200);

    expect(
      newest.body.data.map(
        (event: { details: { teamName: string } }) => event.details.teamName
      )
    ).toStrictEqual(["East 3", "East 2"]);

    const older = await http()
      .get(
        `/api/v1/teams/activity?teamId=${east}&limit=2&cursor=${newest.body.nextCursor}`
      )
      .set("Cookie", ownerCookie)
      .expect(200);

    expect(
      older.body.data.map(
        (event: { details: { kind: string } }) => event.details.kind
      )
    ).toStrictEqual(["team_created"]);

    expect(older.body.nextCursor).toBeNull();

    // A deleted team keeps its log.
    await http()
      .delete(`/api/v1/teams/${east}`)
      .set("Cookie", ownerCookie)
      .expect(204);

    const afterDelete = await http()
      .get(`/api/v1/teams/activity?teamId=${east}&limit=1`)
      .set("Cookie", ownerCookie)
      .expect(200);

    expect(afterDelete.body.data[0].details.kind).toBe("team_deleted");
  });

  it("lists a team's customers with their open loads, and only those the viewer sees", async () => {
    const east = await createTeam(ownerCookie, "East");
    const west = await createTeam(ownerCookie, "West");
    const acme = await createE2eCustomer(app, ownerCookie, "Acme");
    const bolt = await createE2eCustomer(app, ownerCookie, "Bolt");
    const gone = await createE2eCustomer(app, ownerCookie, "Gone");

    await http()
      .put(`/api/v1/customers/${acme.id}/teams`)
      .set("Cookie", ownerCookie)
      .send({ teamIds: [east, west] })
      .expect(200);

    for (const customer of [bolt, gone]) {
      await http()
        .put(`/api/v1/teams/${east}/customers/${customer.id}`)
        .set("Cookie", ownerCookie)
        .expect(204);
    }

    await http()
      .post(`/api/v1/customers/${gone.id}/archive`)
      .set("Cookie", ownerCookie)
      .expect(200);

    // One load under way, one finished: only the first is open.
    for (const [loadNumber, status] of [
      ["L-1", "active"],
      ["L-2", "completed"],
    ] as const) {
      const created = await http()
        .post("/api/v1/deliveries")
        .set("Cookie", ownerCookie)
        .send({
          customerId: acme.id,
          loadNumber,
          stops: [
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
          ],
        })
        .expect(201);

      await db
        .update(deliveries)
        .set({ status })
        .where(eq(deliveries.id, idSchema.parse(created.body).id));
    }

    const asOwner = await http()
      .get(`/api/v1/teams/${east}/customers`)
      .set("Cookie", ownerCookie)
      .expect(200);

    expect(asOwner.body.data).toStrictEqual([
      {
        id: acme.id,
        name: "Acme",
        openLoadCount: 1,
        teams: [
          { id: east, name: "East" },
          { id: west, name: "West" },
        ],
      },
      {
        id: bolt.id,
        name: "Bolt",
        openLoadCount: 0,
        teams: [{ id: east, name: "East" }],
      },
    ]);

    // On West only: of East's customers they see the one West shares.
    const westBroker = await createMemberSession(
      app,
      organizationId,
      "broker",
      "west@teams.test",
      "teams"
    );

    await http()
      .put(`/api/v1/teams/${west}/members/${westBroker.userId}`)
      .set("Cookie", ownerCookie)
      .expect(204);

    const asWestBroker = await http()
      .get(`/api/v1/teams/${east}/customers`)
      .set("Cookie", westBroker.cookie)
      .expect(200);

    expect(
      asWestBroker.body.data.map((row: { name: string }) => row.name)
    ).toStrictEqual(["Acme"]);

    const detail = await http()
      .get(`/api/v1/teams/${west}`)
      .set("Cookie", ownerCookie)
      .expect(200);

    // They signed in to get a session, so they have been active.
    expect(detail.body.members).toStrictEqual([
      expect.objectContaining({
        userId: westBroker.userId,
        lastActiveAt: expect.any(String),
      }),
    ]);

    await http()
      .get(`/api/v1/teams/${organizationId}/customers`)
      .set("Cookie", ownerCookie)
      .expect(404);
  });

  it("refuses team and access writes to brokers, dispatchers and accounting, who can still read", async () => {
    const teamId = await createTeam(ownerCookie, "East");
    const customer = await createE2eCustomer(app, ownerCookie, "Acme");

    for (const role of ["broker", "dispatcher", "accounting"] as const) {
      const member = await createMemberSession(
        app,
        organizationId,
        role,
        `${role}@teams-refused.test`
      );

      await http()
        .get("/api/v1/teams")
        .set("Cookie", member.cookie)
        .expect(200);

      await http()
        .get(`/api/v1/teams/${teamId}`)
        .set("Cookie", member.cookie)
        .expect(200);

      await http()
        .get("/api/v1/teams/access")
        .set("Cookie", member.cookie)
        .expect(200);

      const writes = [
        http()
          .post("/api/v1/teams")
          .send({ name: `By ${role}` }),
        http().patch(`/api/v1/teams/${teamId}`).send({ name: "Renamed" }),
        http().delete(`/api/v1/teams/${teamId}`),
        http().put(`/api/v1/teams/${teamId}/members/${member.userId}`),
        http().put(`/api/v1/teams/${teamId}/customers/${customer.id}`),
        http()
          .put(`/api/v1/customers/${customer.id}/teams`)
          .send({ teamIds: [teamId] }),
        http()
          .put(`/api/v1/organizations/members/${member.userId}/customer-access`)
          .send({ access: "all" }),
        http().get("/api/v1/teams/activity"),
      ];

      for (const write of writes) {
        await write.set("Cookie", member.cookie).expect(403);
      }
    }
  });

  it("fixes owners' and managers' access, and reports a member's own access", async () => {
    const manager = await createMemberSession(
      app,
      organizationId,
      "manager",
      "manager@teams-access.test",
      "none"
    );

    const dispatcher = await createMemberSession(
      app,
      organizationId,
      "dispatcher",
      "dispatcher@teams-access.test",
      "none"
    );

    const teamId = await createTeam(ownerCookie, "East");

    await http()
      .put(`/api/v1/organizations/members/${manager.userId}/customer-access`)
      .set("Cookie", ownerCookie)
      .send({ access: "teams" })
      .expect(409);

    await http()
      .get("/api/v1/teams/access")
      .set("Cookie", manager.cookie)
      .expect(200, { access: "all", restricted: false, teams: [] });

    // No stored access counts as Team customers.
    await http()
      .get("/api/v1/teams/access")
      .set("Cookie", dispatcher.cookie)
      .expect(200, { access: "teams", restricted: true, teams: [] });

    await http()
      .put(`/api/v1/teams/${teamId}/members/${dispatcher.userId}`)
      .set("Cookie", ownerCookie)
      .expect(204);

    await http()
      .get("/api/v1/teams/access")
      .set("Cookie", dispatcher.cookie)
      .expect(200, {
        access: "teams",
        restricted: true,
        teams: [{ id: teamId, name: "East" }],
      });
  });

  it("hides another organization's teams, members and customers", async () => {
    const teamId = await createTeam(ownerCookie, "East");
    const own = await createE2eCustomer(app, ownerCookie, "Own");

    const otherId = await createOtherOrganization();

    const otherManager = await createMemberSession(
      app,
      otherId,
      "manager",
      "manager@teams-other.test"
    );

    const otherCustomer = await createE2eCustomer(
      app,
      otherManager.cookie,
      "Theirs"
    );

    const otherBroker = await createMemberSession(
      app,
      otherId,
      "broker",
      "broker@teams-other.test"
    );

    await http()
      .get(`/api/v1/teams/${teamId}`)
      .set("Cookie", otherManager.cookie)
      .expect(404);

    await http()
      .put(`/api/v1/teams/${teamId}/customers/${otherCustomer.id}`)
      .set("Cookie", otherManager.cookie)
      .expect(404);

    await http()
      .put(`/api/v1/teams/${teamId}/customers/${otherCustomer.id}`)
      .set("Cookie", ownerCookie)
      .expect(404);

    await http()
      .put(`/api/v1/teams/${teamId}/members/${otherBroker.userId}`)
      .set("Cookie", ownerCookie)
      .expect(404);

    await http()
      .put(
        `/api/v1/organizations/members/${otherBroker.userId}/customer-access`
      )
      .set("Cookie", ownerCookie)
      .send({ access: "all" })
      .expect(404);

    await http()
      .put(`/api/v1/customers/${own.id}/teams`)
      .set("Cookie", otherManager.cookie)
      .send({ teamIds: [teamId] })
      .expect(404);
  });
});
