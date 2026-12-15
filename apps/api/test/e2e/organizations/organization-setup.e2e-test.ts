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

async function readDismissedAt(organizationId: string) {
  const [organization] = await db
    .select({ dismissedAt: organizations.setupGuideDismissedAt })
    .from(organizations)
    .where(eq(organizations.id, organizationId));

  return organization?.dismissedAt;
}

describe("organization setup guide (e2e)", () => {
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

  function getProgress(cookie: string) {
    return request(app.getHttpServer())
      .get("/api/v1/organizations/setup-guide")
      .set("Cookie", cookie);
  }

  function dismiss(cookie: string) {
    return request(app.getHttpServer())
      .post("/api/v1/organizations/setup-guide/dismiss")
      .set("Cookie", cookie);
  }

  /** A signed-in `member` of the organization, with it as active. */
  async function joinAsMember(organizationId: string) {
    const email = "setup-member@roadvant.test";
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
    return signInAsRegularUser(app, email);
  }

  it("rejects a caller without a session", async () => {
    await request(app.getHttpServer())
      .get("/api/v1/organizations/setup-guide")
      .expect(401);
  });

  it("shows a new organization's progress to its owner", async () => {
    const { ownerCookie } = await createAdminOrganization(app, "setup-new");

    const response = await getProgress(ownerCookie).expect(200);

    expect(response.body).toStrictEqual({
      dismissedAt: null,
      hasCarrierOrDriver: false,
      hasCustomer: false,
      hasDelivery: false,
      hasDriverRequest: false,
      hasTeammate: false,
      latestDeliveryId: null,
    });
  });

  it("lets a member read the progress but not dismiss the guide", async () => {
    const { organizationId } = await createAdminOrganization(
      app,
      "setup-member"
    );

    const memberCookie = await joinAsMember(organizationId);

    const progress = await getProgress(memberCookie).expect(200);

    expect(progress.body.hasTeammate).toBe(true);

    await dismiss(memberCookie).expect(403);
    await expect(readDismissedAt(organizationId)).resolves.toBeNull();
  });

  it("dismisses the guide once, for the active organization only", async () => {
    const other = await createAdminOrganization(app, "setup-other");
    const active = await createAdminOrganization(app, "setup-active");

    await request(app.getHttpServer())
      .post("/api/auth/organization/set-active")
      .set("Cookie", active.ownerCookie)
      .send({ organizationId: active.organizationId })
      .expect(200);

    const first = await dismiss(active.ownerCookie).expect(200);
    const second = await dismiss(active.ownerCookie).expect(200);

    expect(first.body.dismissedAt).toStrictEqual(expect.any(String));
    expect(second.body.dismissedAt).toBe(first.body.dismissedAt);

    const progress = await getProgress(active.ownerCookie).expect(200);

    expect(progress.body.dismissedAt).toBe(first.body.dismissedAt);

    // Stored as the instant it happened, not shifted by the server's zone.
    expect(
      Math.abs(Date.now() - new Date(first.body.dismissedAt).getTime())
    ).toBeLessThan(60_000);

    await expect(readDismissedAt(other.organizationId)).resolves.toBeNull();
  });
});
