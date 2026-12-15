import type { INestApplication } from "@nestjs/common";
import { eq } from "drizzle-orm";
import request from "supertest";

import { members, users } from "@/core/database/schemas";

import { db } from "../../helpers/test-database";
import { createAdminOrganization } from "../helpers/admin-organization";
import { createE2eApp } from "../helpers/app-harness";
import { signUpAsRegularUser } from "../helpers/auth-helper";
import { createMemberSession } from "../helpers/organization-member";
import { resetE2eState } from "../helpers/reset-state";

describe("organization member routes (e2e)", () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createE2eApp();
  });

  beforeEach(async () => {
    await resetE2eState(app);
  });

  afterAll(async () => {
    await app.close();
  });

  it("lists and removes a member from the active organization", async () => {
    const { organizationId, ownerCookie } = await createAdminOrganization(
      app,
      "member-route-test"
    );

    const email = "member-route@roadvant.test";
    await signUpAsRegularUser(app, email);

    const [user] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, email));

    if (!user) {
      throw new Error("Member fixture was not created");
    }

    const [member] = await db
      .insert(members)
      .values({ organizationId, role: "dispatcher", userId: user.id })
      .returning({ id: members.id });

    if (!member) {
      throw new Error("Membership fixture was not created");
    }

    const listed = await request(app.getHttpServer())
      .get("/api/v1/organizations/members")
      .set("Cookie", ownerCookie)
      .expect(200);

    expect(listed.body.data).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: member.id })])
    );

    const removed = await request(app.getHttpServer())
      .delete(`/api/v1/organizations/members/${member.id}`)
      .set("Cookie", ownerCookie)
      .expect(200);

    expect(removed.body.id).toBe(member.id);

    const remaining = await db
      .select({ id: members.id })
      .from(members)
      .where(eq(members.id, member.id));

    expect(remaining).toEqual([]);
  });

  describe("role changes", () => {
    it.each(["member", "admin", "broker,dispatcher"])(
      "rejects the role %s and keeps the member's role",
      async (role) => {
        const { organizationId, ownerCookie } = await createAdminOrganization(
          app,
          "role-validation-test"
        );

        const dispatcher = await createMemberSession(
          app,
          organizationId,
          "dispatcher"
        );

        await request(app.getHttpServer())
          .post("/api/auth/organization/update-member-role")
          .set("Cookie", ownerCookie)
          .send({ memberId: dispatcher.memberId, organizationId, role })
          .expect(400);

        const [unchanged] = await db
          .select({ role: members.role })
          .from(members)
          .where(eq(members.id, dispatcher.memberId));

        expect(unchanged).toEqual({ role: "dispatcher" });
      }
    );

    it("refuses a manager who assigns the owner role and keeps the role", async () => {
      const { organizationId } = await createAdminOrganization(
        app,
        "role-owner-grant-test"
      );

      const manager = await createMemberSession(app, organizationId, "manager");

      const dispatcher = await createMemberSession(
        app,
        organizationId,
        "dispatcher"
      );

      await request(app.getHttpServer())
        .post("/api/auth/organization/update-member-role")
        .set("Cookie", manager.cookie)
        .send({
          memberId: dispatcher.memberId,
          organizationId,
          role: "owner",
        })
        .expect(403);

      const [unchanged] = await db
        .select({ role: members.role })
        .from(members)
        .where(eq(members.id, dispatcher.memberId));

      expect(unchanged).toEqual({ role: "dispatcher" });
    });
  });

  describe("as a manager", () => {
    it("cannot change or remove the owner", async () => {
      const { organizationId, adminId } = await createAdminOrganization(
        app,
        "owner-protection-test"
      );

      const manager = await createMemberSession(app, organizationId, "manager");

      const [owner] = await db
        .select({ id: members.id })
        .from(members)
        .where(eq(members.userId, adminId));

      if (!owner) {
        throw new Error("Owner membership fixture was not found");
      }

      await request(app.getHttpServer())
        .post("/api/auth/organization/update-member-role")
        .set("Cookie", manager.cookie)
        .send({ memberId: owner.id, organizationId, role: "dispatcher" })
        .expect(403);

      await request(app.getHttpServer())
        .delete(`/api/v1/organizations/members/${owner.id}`)
        .set("Cookie", manager.cookie)
        .expect(400);

      const [unchanged] = await db
        .select({ role: members.role })
        .from(members)
        .where(eq(members.id, owner.id));

      expect(unchanged).toEqual({ role: "owner" });
    });

    it("can change a dispatcher's role", async () => {
      const { organizationId } = await createAdminOrganization(
        app,
        "role-change-test"
      );

      const manager = await createMemberSession(app, organizationId, "manager");

      const dispatcher = await createMemberSession(
        app,
        organizationId,
        "dispatcher"
      );

      await request(app.getHttpServer())
        .post("/api/auth/organization/update-member-role")
        .set("Cookie", manager.cookie)
        .send({
          memberId: dispatcher.memberId,
          organizationId,
          role: "accounting",
        })
        .expect(200);

      const [changed] = await db
        .select({ role: members.role })
        .from(members)
        .where(eq(members.id, dispatcher.memberId));

      expect(changed).toEqual({ role: "accounting" });
    });
  });
});
