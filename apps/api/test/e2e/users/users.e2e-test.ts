import type { INestApplication } from "@nestjs/common";
import { eq } from "drizzle-orm";
import request from "supertest";

import { users } from "@/core/database/schemas";

import { db } from "../../helpers/test-database";
import { TEST_ADMIN_EMAIL } from "../../helpers/test-environment";
import { createAdminOrganization } from "../helpers/admin-organization";
import { createE2eApp } from "../helpers/app-harness";
import {
  signInAsInitialAdmin,
  signUpAsRegularUser,
} from "../helpers/auth-helper";
import { createMemberSession } from "../helpers/organization-member";
import { resetE2eState } from "../helpers/reset-state";

async function findUserId(email: string) {
  const [user] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, email));

  return user?.id;
}

describe("user routes (e2e)", () => {
  let app: INestApplication;
  let adminCookie: string;

  beforeAll(async () => {
    app = await createE2eApp();
  });

  beforeEach(async () => {
    await resetE2eState(app);
    adminCookie = await signInAsInitialAdmin(app);
  });

  afterAll(async () => {
    await app.close();
  });

  it("lists users for a superadmin", async () => {
    const listed = await request(app.getHttpServer())
      .get("/api/v1/users")
      .set("Cookie", adminCookie)
      .expect(200);

    expect(listed.body.meta.total).toBe(1);
  });

  it("creates and updates a user through HTTP", async () => {
    await request(app.getHttpServer())
      .post("/api/v1/users")
      .set("Cookie", adminCookie)
      .send({
        email: "managed@roadvant.test",
        name: "Managed User",
        role: "user",
      })
      .expect(201);

    const listed = await request(app.getHttpServer())
      .get("/api/v1/users?search=Managed%20User")
      .set("Cookie", adminCookie)
      .expect(200);

    const [user] = listed.body.data;

    expect(user).toMatchObject({
      email: "managed@roadvant.test",
      name: "Managed User",
    });

    const updated = await request(app.getHttpServer())
      .patch(`/api/v1/users/${user.id}`)
      .set("Cookie", adminCookie)
      .send({ email: user.email, name: "Updated User", role: "user" })
      .expect(200);

    expect(updated.body.name).toBe("Updated User");
  });

  it("lists each user's organizations and when they were last active", async () => {
    const { organizationId } = await createAdminOrganization(
      app,
      "user-directory"
    );

    await createMemberSession(
      app,
      organizationId,
      "dispatcher",
      "dispatcher@roadvant.test"
    );

    // Matches the email, not the name.
    const response = await request(app.getHttpServer())
      .get("/api/v1/users?search=dispatcher%40roadvant")
      .set("Cookie", adminCookie)
      .expect(200);

    expect(response.body.data).toEqual([
      expect.objectContaining({
        email: "dispatcher@roadvant.test",
        lastActiveAt: expect.any(String),
        organizations: [
          {
            id: organizationId,
            logo: null,
            name: "Test Organization",
            role: "dispatcher",
          },
        ],
      }),
    ]);
  });

  it("narrows the list to users active within a number of days", async () => {
    const { organizationId } = await createAdminOrganization(
      app,
      "recent-activity"
    );

    await createMemberSession(
      app,
      organizationId,
      "dispatcher",
      "recent@roadvant.test"
    );

    await createMemberSession(
      app,
      organizationId,
      "broker",
      "dormant@roadvant.test"
    );

    await db
      .update(users)
      .set({ lastActiveAt: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) })
      .where(eq(users.email, "dormant@roadvant.test"));

    const response = await request(app.getHttpServer())
      .get("/api/v1/users?activeWithinDays=7&search=roadvant.test")
      .set("Cookie", adminCookie)
      .expect(200);

    const emails = response.body.data.map(
      (user: { email: string }) => user.email
    );

    expect(emails).toContain("recent@roadvant.test");
    expect(emails).not.toContain("dormant@roadvant.test");
  });

  it("returns one user with their organizations, and 404 for an unknown id", async () => {
    const { organizationId } = await createAdminOrganization(
      app,
      "user-detail"
    );

    const member = await createMemberSession(
      app,
      organizationId,
      "dispatcher",
      "detail@roadvant.test"
    );

    const found = await request(app.getHttpServer())
      .get(`/api/v1/users/${member.userId}`)
      .set("Cookie", adminCookie)
      .expect(200);

    expect(found.body).toMatchObject({
      email: "detail@roadvant.test",
      id: member.userId,
      organizations: [
        { id: organizationId, name: "Test Organization", role: "dispatcher" },
      ],
    });

    await request(app.getHttpServer())
      .get("/api/v1/users/00000000-0000-4000-8000-000000000000")
      .set("Cookie", adminCookie)
      .expect(404);
  });

  it("does not let an organization member read a user", async () => {
    const { organizationId } = await createAdminOrganization(
      app,
      "user-detail-forbidden"
    );

    const memberSession = await createMemberSession(
      app,
      organizationId,
      "dispatcher",
      "outsider@roadvant.test"
    );

    const [platformAdmin] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, TEST_ADMIN_EMAIL));

    await request(app.getHttpServer())
      .get(`/api/v1/users/${platformAdmin?.id}`)
      .set("Cookie", memberSession.cookie)
      .expect(403);
  });

  it("hides admins, superadmins and deleted users from a platform admin", async () => {
    const adminViewerCookie = await signUpAsRegularUser(
      app,
      "viewer@roadvant.test"
    );

    await signUpAsRegularUser(app, "ordinary@roadvant.test");
    await signUpAsRegularUser(app, "leaving@roadvant.test");

    await db
      .update(users)
      .set({ role: "admin" })
      .where(eq(users.email, "viewer@roadvant.test"));

    await db
      .update(users)
      .set({ deletionRequestedAt: new Date() })
      .where(eq(users.email, "leaving@roadvant.test"));

    const read = async (email: string) =>
      request(app.getHttpServer())
        .get(`/api/v1/users/${await findUserId(email)}`)
        .set("Cookie", adminViewerCookie);

    await expect(read("ordinary@roadvant.test")).resolves.toHaveProperty(
      "status",
      200
    );

    // The superadmin and the viewer's own admin account are out of an admin's sight.
    await expect(read(TEST_ADMIN_EMAIL)).resolves.toHaveProperty("status", 404);

    await expect(read("viewer@roadvant.test")).resolves.toHaveProperty(
      "status",
      404
    );

    await expect(read("leaving@roadvant.test")).resolves.toHaveProperty(
      "status",
      404
    );
  });

  it("counts each group as its list would, under the same search", async () => {
    await signUpAsRegularUser(app, "counted_one@roadvant.test");
    await signUpAsRegularUser(app, "counted-two@roadvant.test");

    await db
      .update(users)
      .set({ banned: true })
      .where(eq(users.email, "counted_one@roadvant.test"));

    // `_` is typed literally: it must not match the dash in the other address.
    const counts = await request(app.getHttpServer())
      .get("/api/v1/users/counts?search=counted_&excludeSelf=true")
      .set("Cookie", adminCookie)
      .expect(200);

    expect(counts.body).toMatchObject({ admins: 0, banned: 1, total: 1 });

    const banned = await request(app.getHttpServer())
      .get("/api/v1/users?search=counted_&status=banned&excludeSelf=true")
      .set("Cookie", adminCookie)
      .expect(200);

    expect(banned.body.meta.total).toBe(counts.body.banned);
  });

  it("does not count an impersonated session as the user's activity", async () => {
    const { organizationId } = await createAdminOrganization(
      app,
      "impersonation-activity"
    );

    await createMemberSession(
      app,
      organizationId,
      "broker",
      "impersonated@roadvant.test"
    );

    const [user] = await db
      .update(users)
      .set({ lastActiveAt: null })
      .where(eq(users.email, "impersonated@roadvant.test"))
      .returning({ id: users.id });

    await request(app.getHttpServer())
      .post("/api/auth/admin/impersonate-user")
      .set("Cookie", adminCookie)
      .send({ userId: user?.id })
      .expect(200);

    const [saved] = await db
      .select({ lastActiveAt: users.lastActiveAt })
      .from(users)
      .where(eq(users.email, "impersonated@roadvant.test"));

    expect(saved?.lastActiveAt).toBeNull();
  });

  it("lists the signed-in user's organizations", async () => {
    const response = await request(app.getHttpServer())
      .get("/api/v1/users/me/organizations")
      .set("Cookie", adminCookie)
      .expect(200);

    expect(response.body).toEqual([]);
  });
});
