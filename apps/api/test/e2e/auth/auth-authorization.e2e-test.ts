import type { INestApplication } from "@nestjs/common";
import { eq } from "drizzle-orm";
import request from "supertest";

import { sessions, users } from "@/core/database/schemas";

import { db } from "../../helpers/test-database";
import { TEST_ADMIN_EMAIL } from "../../helpers/test-environment";
import { createE2eApp } from "../helpers/app-harness";
import {
  signInAsInitialAdmin,
  signUpAsRegularUser,
} from "../helpers/auth-helper";
import { resetE2eState } from "../helpers/reset-state";

async function findUserId(email: string) {
  const [user] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, email));

  return user?.id;
}

/** The Better Auth admin endpoints that act on the user named in the body. */
const USER_TARGET_PATHS = [
  "ban-user",
  "impersonate-user",
  "list-user-sessions",
  "revoke-user-sessions",
  "unban-user",
];

type AdminRequestBody = {
  data?: { role: string };
  newPassword?: string;
  role?: string;
  sessionToken?: string;
  userId?: string;
};

describe("authentication and authorization (e2e)", () => {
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

  it("rejects a protected route without a session", async () => {
    await request(app.getHttpServer()).get("/api/v1/users").expect(401);
  });

  it("allows the initial superadmin to list users", async () => {
    const cookie = await signInAsInitialAdmin(app);

    await request(app.getHttpServer())
      .get("/api/v1/users")
      .set("Cookie", cookie)
      .expect(200);
  });

  it("rejects a regular user from listing users", async () => {
    const cookie = await signUpAsRegularUser(app);

    await request(app.getHttpServer())
      .get("/api/v1/users")
      .set("Cookie", cookie)
      .expect(403);
  });

  it("rejects a regular user from listing global memberships", async () => {
    const cookie = await signUpAsRegularUser(
      app,
      "membership-reader@roadvant.test"
    );

    await request(app.getHttpServer())
      .get("/api/v1/members")
      .set("Cookie", cookie)
      .expect(403);
  });

  describe("Better Auth admin endpoints", () => {
    /** Signs up a user and makes them a platform admin (not a superadmin). */
    async function signUpAsAdmin(email: string) {
      const cookie = await signUpAsRegularUser(app, email);

      await db
        .update(users)
        .set({ role: "admin" })
        .where(eq(users.email, email));

      return cookie;
    }

    const post = (path: string, cookie: string, body: AdminRequestBody) =>
      request(app.getHttpServer())
        .post(`/api/auth/admin/${path}`)
        .set("Cookie", cookie)
        .send(body);

    it("keeps an admin from acting on a superadmin or another admin", async () => {
      await signInAsInitialAdmin(app);
      const adminCookie = await signUpAsAdmin("admin@roadvant.test");
      await signUpAsAdmin("other-admin@roadvant.test");

      const superadminId = await findUserId(TEST_ADMIN_EMAIL);
      const otherAdminId = await findUserId("other-admin@roadvant.test");

      const responses = await Promise.all(
        [superadminId, otherAdminId].flatMap((userId) =>
          USER_TARGET_PATHS.map((path) => post(path, adminCookie, { userId }))
        )
      );

      expect(responses.map((response) => response.status)).toStrictEqual(
        responses.map(() => 404)
      );

      const [superadminSession] = await db
        .select({ token: sessions.token })
        .from(sessions)
        .where(eq(sessions.userId, superadminId ?? ""));

      await post("revoke-user-session", adminCookie, {
        sessionToken: superadminSession?.token,
      }).expect(404);

      const [superadmin] = await db
        .select({ banned: users.banned })
        .from(users)
        .where(eq(users.email, TEST_ADMIN_EMAIL));

      expect(superadmin?.banned).toBeFalsy();

      // Nothing was signed out.
      await expect(
        db.$count(sessions, eq(sessions.userId, superadminId ?? ""))
      ).resolves.toBe(1);
    });

    it("lets an admin act on an ordinary user, and a superadmin on an admin", async () => {
      const superadminCookie = await signInAsInitialAdmin(app);
      const adminCookie = await signUpAsAdmin("admin@roadvant.test");
      await signUpAsRegularUser(app, "ordinary@roadvant.test");

      const ordinaryId = await findUserId("ordinary@roadvant.test");
      const adminId = await findUserId("admin@roadvant.test");

      await post("ban-user", adminCookie, { userId: ordinaryId }).expect(200);
      await post("unban-user", adminCookie, { userId: ordinaryId }).expect(200);

      await post("ban-user", superadminCookie, { userId: adminId }).expect(200);
    });

    it("serves no user reads or writes that bypass the users routes", async () => {
      const adminCookie = await signUpAsAdmin("admin@roadvant.test");
      const adminId = await findUserId("admin@roadvant.test");

      await post("set-role", adminCookie, {
        role: "superadmin",
        userId: adminId,
      }).expect(404);

      await post("set-user-password", adminCookie, {
        newPassword: "Password456!",
        userId: adminId,
      }).expect(404);

      await post("update-user", adminCookie, {
        data: { role: "superadmin" },
        userId: adminId,
      }).expect(404);

      await request(app.getHttpServer())
        .get("/api/auth/admin/list-users")
        .set("Cookie", adminCookie)
        .expect(404);

      const [admin] = await db
        .select({ role: users.role })
        .from(users)
        .where(eq(users.email, "admin@roadvant.test"));

      expect(admin?.role).toBe("admin");
    });
  });
});
