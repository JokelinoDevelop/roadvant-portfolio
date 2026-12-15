import type { INestApplication } from "@nestjs/common";
import { eq } from "drizzle-orm";
import request from "supertest";
import { z } from "zod";

import { users } from "@/core/database/schemas";

import { db } from "../../helpers/test-database";
import { TEST_ADMIN_EMAIL } from "../../helpers/test-environment";
import { signInAsInitialAdmin } from "./auth-helper";

export async function createAdminOrganization(
  app: INestApplication,
  slug: string
) {
  const [admin] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, TEST_ADMIN_EMAIL));

  if (!admin) {
    throw new Error("E2E admin missing");
  }

  const adminCookie = await signInAsInitialAdmin(app);

  const response = await request(app.getHttpServer())
    .post("/api/v1/organizations")
    .set("Cookie", adminCookie)
    .send({ name: "Test Organization", slug, userId: admin.id })
    .expect(201);

  return {
    adminId: admin.id,
    organizationId: z.string().parse(response.body.id),
    ownerCookie: await signInAsInitialAdmin(app),
  };
}
