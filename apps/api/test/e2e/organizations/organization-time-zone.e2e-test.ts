import type { INestApplication } from "@nestjs/common";
import { eq } from "drizzle-orm";
import request from "supertest";

import { members, organizations, users } from "@/core/database/schemas";

import { db } from "../../helpers/test-database";
import { createAdminOrganization } from "../helpers/admin-organization";
import { createE2eApp } from "../helpers/app-harness";
import {
  signInAsRegularUser,
  signUpAsRegularUser,
} from "../helpers/auth-helper";
import { resetE2eState } from "../helpers/reset-state";

async function readTimeZone(organizationId: string) {
  const [organization] = await db
    .select({ timeZone: organizations.timeZone })
    .from(organizations)
    .where(eq(organizations.id, organizationId));

  return organization?.timeZone;
}

describe("organization time zone (e2e)", () => {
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

  function updateOrganization(cookie: string, data: { timeZone: string }) {
    return request(app.getHttpServer())
      .post("/api/auth/organization/update")
      .set("Cookie", cookie)
      .send({ data });
  }

  it("defaults new organizations to America/Chicago", async () => {
    const { organizationId } = await createAdminOrganization(app, "tz-default");

    await expect(readTimeZone(organizationId)).resolves.toBe("America/Chicago");
  });

  it("lets the owner change only the active organization's zone", async () => {
    const first = await createAdminOrganization(app, "tz-first");
    const second = await createAdminOrganization(app, "tz-second");

    await request(app.getHttpServer())
      .post("/api/auth/organization/set-active")
      .set("Cookie", second.ownerCookie)
      .send({ organizationId: second.organizationId })
      .expect(200);

    const response = await updateOrganization(second.ownerCookie, {
      timeZone: "America/New_York",
    }).expect(200);

    expect(response.body.timeZone).toBe("America/New_York");

    await expect(readTimeZone(second.organizationId)).resolves.toBe(
      "America/New_York"
    );

    await expect(readTimeZone(first.organizationId)).resolves.toBe(
      "America/Chicago"
    );
  });

  it("rejects a zone that is not IANA", async () => {
    const { organizationId, ownerCookie } = await createAdminOrganization(
      app,
      "tz-invalid"
    );

    const response = await updateOrganization(ownerCookie, {
      timeZone: "Mars/Olympus_Mons",
    });

    expect(response.status).toBe(400);
    await expect(readTimeZone(organizationId)).resolves.toBe("America/Chicago");
  });

  it("rejects a member's change", async () => {
    const { organizationId } = await createAdminOrganization(app, "tz-member");
    const email = "tz-member@roadvant.test";
    await signUpAsRegularUser(app, email);

    const [user] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, email));

    if (!user) {
      throw new Error("Member fixture was not created");
    }

    await db
      .insert(members)
      .values({ organizationId, role: "dispatcher", userId: user.id });

    // Sign in after joining so the new session's active organization is set.
    const memberCookie = await signInAsRegularUser(app, email);

    const response = await updateOrganization(memberCookie, {
      timeZone: "Europe/Berlin",
    });

    expect(response.status).toBe(403);
    await expect(readTimeZone(organizationId)).resolves.toBe("America/Chicago");
  });
});
