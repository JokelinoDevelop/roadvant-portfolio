import type { INestApplication } from "@nestjs/common";
import type { CustomerAccess } from "@roadvant/shared/teams";
import { eq } from "drizzle-orm";
import request from "supertest";

import type { OrganizationRole } from "@/auth/organization.permissions";
import { memberCustomerAccess, members, users } from "@/core/database/schemas";

import { db } from "../../helpers/test-database";
import { readSessionCookie, signUpAsRegularUser } from "./auth-helper";

/**
 * Signs up a user, gives them `role` in the organization and returns a session
 * with that organization active, so a test can act as that role. The member
 * sees all customers unless `customerAccess` says otherwise, as members do in
 * an organization that does not use teams.
 */
export async function createMemberSession(
  app: INestApplication,
  organizationId: string,
  role: OrganizationRole,
  email = `${role}-${Date.now()}@roadvant.test`,
  customerAccess: CustomerAccess | "none" = "all"
) {
  const initialCookie = await signUpAsRegularUser(app, email);

  const [user] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, email));

  if (!user) {
    throw new Error(`${role} fixture user was not created`);
  }

  const [member] = await db
    .insert(members)
    .values({ organizationId, role, userId: user.id })
    .returning({ id: members.id });

  if (!member) {
    throw new Error(`${role} membership fixture was not created`);
  }

  if (customerAccess !== "none") {
    await db
      .insert(memberCustomerAccess)
      .values({ organizationId, userId: user.id, access: customerAccess });
  }

  const activated = await request(app.getHttpServer())
    .post("/api/auth/organization/set-active")
    .set("Cookie", initialCookie)
    .send({ organizationId })
    .expect(200);

  return {
    cookie: readSessionCookie(activated),
    memberId: member.id,
    userId: user.id,
  };
}
