import type { INestApplication } from "@nestjs/common";
import { sendOrganizationInvitationMail } from "@roadvant/email";
import { eq } from "drizzle-orm";
import request from "supertest";
import { vi } from "vitest";
import { z } from "zod";

import { invitations, members, users } from "@/core/database/schemas";

import { db } from "../../helpers/test-database";
import { createAdminOrganization } from "../helpers/admin-organization";
import { createE2eApp } from "../helpers/app-harness";
import { signUpAsRegularUser } from "../helpers/auth-helper";
import { createMemberSession } from "../helpers/organization-member";
import { resetE2eState } from "../helpers/reset-state";

vi.mock(import("@roadvant/email"), async (importOriginal) => ({
  ...(await importOriginal()),
  sendOrganizationInvitationMail:
    vi.fn<typeof sendOrganizationInvitationMail>(),
}));

describe("organization invitation routes (e2e)", () => {
  let app: INestApplication;
  let organizationId: string;
  let ownerCookie: string;

  beforeAll(async () => {
    app = await createE2eApp();
  });

  beforeEach(async () => {
    await resetE2eState(app);

    ({ organizationId, ownerCookie } = await createAdminOrganization(
      app,
      "invitation-route-test"
    ));

    vi.mocked(sendOrganizationInvitationMail).mockClear();
  });

  afterAll(async () => {
    await app.close();
  });

  it("creates, lists, resends, and cancels a pending invitation", async () => {
    const created = await request(app.getHttpServer())
      .post("/api/v1/organizations/invitations")
      .set("Cookie", ownerCookie)
      .send({ email: "Invitee@Roadvant.test", role: "dispatcher" })
      .expect(201);

    expect(created.body).toMatchObject({
      email: "invitee@roadvant.test",
      role: "dispatcher",
      status: "pending",
    });

    await vi.waitFor(() => {
      expect(sendOrganizationInvitationMail).toHaveBeenCalledOnce();
    });

    const invitationId = z.string().parse(created.body.id);

    const listed = await request(app.getHttpServer())
      .get("/api/v1/organizations/invitations")
      .set("Cookie", ownerCookie)
      .expect(200);

    expect(listed.body).toEqual([
      expect.objectContaining({ id: invitationId }),
    ]);

    const resent = await request(app.getHttpServer())
      .post(`/api/v1/organizations/invitations/${invitationId}/resend`)
      .set("Cookie", ownerCookie)
      .expect(200);

    expect(resent.body.email).toBe("invitee@roadvant.test");
    expect(resent.body.role).toBe("dispatcher");

    await vi.waitFor(() => {
      expect(sendOrganizationInvitationMail).toHaveBeenCalledTimes(2);
    });

    await request(app.getHttpServer())
      .delete(`/api/v1/organizations/invitations/${resent.body.id}`)
      .set("Cookie", ownerCookie)
      .expect(204);

    const afterCancel = await request(app.getHttpServer())
      .get("/api/v1/organizations/invitations")
      .set("Cookie", ownerCookie)
      .expect(200);

    expect(afterCancel.body).toEqual([]);
  });

  it("requires a role and stores the one it is given", async () => {
    await request(app.getHttpServer())
      .post("/api/v1/organizations/invitations")
      .set("Cookie", ownerCookie)
      .send({ email: "norole@roadvant.test" })
      .expect(400);

    await request(app.getHttpServer())
      .post("/api/v1/organizations/invitations")
      .set("Cookie", ownerCookie)
      .send({ email: "norole@roadvant.test", role: "member" })
      .expect(400);

    const created = await request(app.getHttpServer())
      .post("/api/v1/organizations/invitations")
      .set("Cookie", ownerCookie)
      .send({ email: "accountant@roadvant.test", role: "accounting" })
      .expect(201);

    expect(created.body.role).toBe("accounting");

    const listed = await request(app.getHttpServer())
      .get("/api/v1/organizations/invitations")
      .set("Cookie", ownerCookie)
      .expect(200);

    expect(listed.body).toEqual([
      expect.objectContaining({
        id: created.body.id,
        email: "accountant@roadvant.test",
        role: "accounting",
      }),
    ]);
  });

  it("refuses an owner invitation even from the owner", async () => {
    await request(app.getHttpServer())
      .post("/api/v1/organizations/invitations")
      .set("Cookie", ownerCookie)
      .send({ email: "second-owner@roadvant.test", role: "owner" })
      .expect(400);

    const listed = await request(app.getHttpServer())
      .get("/api/v1/organizations/invitations")
      .set("Cookie", ownerCookie)
      .expect(200);

    expect(listed.body).toEqual([]);
    expect(sendOrganizationInvitationMail).not.toHaveBeenCalled();
  });

  it("refuses a manager who invites an owner", async () => {
    const manager = await createMemberSession(app, organizationId, "manager");

    await request(app.getHttpServer())
      .post("/api/v1/organizations/invitations")
      .set("Cookie", manager.cookie)
      .send({ email: "new-owner@roadvant.test", role: "owner" })
      .expect(400);

    await request(app.getHttpServer())
      .post("/api/v1/organizations/invitations")
      .set("Cookie", manager.cookie)
      .send({ email: "new-broker@roadvant.test", role: "broker" })
      .expect(201);

    await vi.waitFor(() => {
      expect(sendOrganizationInvitationMail).toHaveBeenCalledOnce();
    });
  });

  it("lets an invited user who never verified their email join", async () => {
    const created = await request(app.getHttpServer())
      .post("/api/v1/organizations/invitations")
      .set("Cookie", ownerCookie)
      .send({ email: "invitee@roadvant.test", role: "dispatcher" })
      .expect(201);

    const inviteeCookie = await signUpAsRegularUser(
      app,
      "invitee@roadvant.test"
    );

    await request(app.getHttpServer())
      .post("/api/auth/organization/accept-invitation")
      .set("Cookie", inviteeCookie)
      .send({ invitationId: created.body.id })
      .expect(200);

    const [invitee] = await db
      .select({
        emailVerified: users.emailVerified,
        organizationId: members.organizationId,
      })
      .from(users)
      .innerJoin(members, eq(members.userId, users.id))
      .where(eq(users.email, "invitee@roadvant.test"));

    expect(invitee).toStrictEqual({ emailVerified: false, organizationId });
  });

  it("shows a signed-out invitee the company, the invited address and whether to sign in", async () => {
    const created = await request(app.getHttpServer())
      .post("/api/v1/organizations/invitations")
      .set("Cookie", ownerCookie)
      .send({ email: "invitee@roadvant.test", role: "dispatcher" })
      .expect(201);

    const invitationPath = `/api/v1/public/invitations/${created.body.id}`;

    const beforeSignUp = await request(app.getHttpServer())
      .get(invitationPath)
      .expect(200);

    expect(beforeSignUp.body).toStrictEqual({
      hasAccount: false,
      invitedEmail: "invitee@roadvant.test",
      organizationName: "Test Organization",
    });

    await signUpAsRegularUser(app, "invitee@roadvant.test");

    const afterSignUp = await request(app.getHttpServer())
      .get(invitationPath)
      .expect(200);

    expect(afterSignUp.body.hasAccount).toBeTruthy();
  });

  it("tells a signed-out visitor nothing about an expired, canceled or unknown invitation", async () => {
    const expired = await request(app.getHttpServer())
      .post("/api/v1/organizations/invitations")
      .set("Cookie", ownerCookie)
      .send({ email: "expired@roadvant.test", role: "dispatcher" })
      .expect(201);

    await db
      .update(invitations)
      .set({ expiresAt: new Date(Date.now() - 60_000) })
      .where(eq(invitations.id, expired.body.id));

    const canceled = await request(app.getHttpServer())
      .post("/api/v1/organizations/invitations")
      .set("Cookie", ownerCookie)
      .send({ email: "canceled@roadvant.test", role: "dispatcher" })
      .expect(201);

    await request(app.getHttpServer())
      .delete(`/api/v1/organizations/invitations/${canceled.body.id}`)
      .set("Cookie", ownerCookie)
      .expect(204);

    const neverIssued = "00000000-0000-4000-8000-000000000000";

    const responses = await Promise.all(
      [expired.body.id, canceled.body.id, neverIssued].map((invitationId) =>
        request(app.getHttpServer()).get(
          `/api/v1/public/invitations/${invitationId}`
        )
      )
    );

    expect(
      responses.map(({ body, status }) => ({ message: body.message, status }))
    ).toStrictEqual(
      Array.from({ length: 3 }, () => ({
        message: "This invitation is no longer valid.",
        status: 404,
      }))
    );

    await request(app.getHttpServer())
      .get("/api/v1/public/invitations/not-a-uuid")
      .expect(400);
  });
});
