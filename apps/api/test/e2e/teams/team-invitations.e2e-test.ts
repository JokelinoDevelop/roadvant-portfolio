import type { INestApplication } from "@nestjs/common";
// oxlint-disable eslint/no-await-in-loop -- HTTP assertions intentionally run one request at a time.
import { sendOrganizationInvitationMail } from "@roadvant/email";
import request from "supertest";
import { vi } from "vitest";
import { z } from "zod";

import { createAdminOrganization } from "../helpers/admin-organization";
import { createE2eApp } from "../helpers/app-harness";
import { signUpAsRegularUser } from "../helpers/auth-helper";
import { createE2eCustomer } from "../helpers/customer";
import { resetE2eState } from "../helpers/reset-state";

vi.mock(import("@roadvant/email"), async (importOriginal) => ({
  ...(await importOriginal()),
  sendOrganizationInvitationMail:
    vi.fn<typeof sendOrganizationInvitationMail>(),
}));

const idSchema = z.object({ id: z.string() });

/** The invitation fields under test, beside the invitee's email. */
type InvitationGrantsBody = {
  role: "broker" | "dispatcher";
  customerAccess?: "all" | "teams";
  teamIds?: string[];
};

describe("invitations with customer access and teams (e2e)", () => {
  let app: INestApplication;
  let ownerCookie: string;
  let northId: string;
  let southCustomerName: string;

  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createE2eApp();
  });

  beforeEach(async () => {
    await resetE2eState(app);
    ({ ownerCookie } = await createAdminOrganization(app, "team-invitations"));

    const north = await http()
      .post("/api/v1/teams")
      .set("Cookie", ownerCookie)
      .send({ name: "North" })
      .expect(201);

    northId = idSchema.parse(north.body).id;

    const northCustomer = await createE2eCustomer(
      app,
      ownerCookie,
      "North customer"
    );

    const southCustomer = await createE2eCustomer(
      app,
      ownerCookie,
      "South customer"
    );

    southCustomerName = southCustomer.name;

    await http()
      .put(`/api/v1/teams/${northId}/customers/${northCustomer.id}`)
      .set("Cookie", ownerCookie)
      .expect(204);
  });

  afterAll(async () => {
    await app.close();
  });

  async function inviteAndAccept(email: string, body: InvitationGrantsBody) {
    const created = await http()
      .post("/api/v1/organizations/invitations")
      .set("Cookie", ownerCookie)
      .send({ email, ...body })
      .expect(201);

    const inviteeCookie = await signUpAsRegularUser(app, email);

    await http()
      .post("/api/auth/organization/accept-invitation")
      .set("Cookie", inviteeCookie)
      .send({ invitationId: created.body.id })
      .expect(200);

    return { invitation: created.body, cookie: inviteeCookie };
  }

  async function customerNames(cookie: string) {
    const response = await http()
      .get("/api/v1/customers?pageSize=100")
      .set("Cookie", cookie)
      .expect(200);

    return response.body.data
      .map((row: { name: string }) => row.name)
      .toSorted();
  }

  it("puts an invited broker on the named teams with Team customers access", async () => {
    const { invitation, cookie } = await inviteAndAccept("broker@invite.test", {
      role: "broker",
      teamIds: [northId],
    });

    // The organization has a team, so access defaults to Team customers.
    expect(invitation).toMatchObject({
      customerAccess: "teams",
      teams: [{ id: northId, name: "North" }],
    });

    expect(await customerNames(cookie)).toStrictEqual(["North customer"]);

    await http()
      .get("/api/v1/teams/access")
      .set("Cookie", cookie)
      .expect(200, {
        access: "teams",
        restricted: true,
        teams: [{ id: northId, name: "North" }],
      });
  });

  it("gives an invited dispatcher with All customers every customer", async () => {
    const { cookie } = await inviteAndAccept("dispatcher@invite.test", {
      role: "dispatcher",
      customerAccess: "all",
    });

    expect(await customerNames(cookie)).toStrictEqual(
      ["North customer", southCustomerName].toSorted()
    );
  });

  it("lists pending invitations with what they grant", async () => {
    await http()
      .post("/api/v1/organizations/invitations")
      .set("Cookie", ownerCookie)
      .send({
        email: "pending@invite.test",
        role: "broker",
        teamIds: [northId],
      })
      .expect(201);

    const list = await http()
      .get("/api/v1/organizations/invitations")
      .set("Cookie", ownerCookie)
      .expect(200);

    expect(list.body).toStrictEqual([
      expect.objectContaining({
        email: "pending@invite.test",
        customerAccess: "teams",
        teams: [{ id: northId, name: "North" }],
      }),
    ]);
  });

  it("refuses another organization's team and creates no invitation", async () => {
    await http()
      .post("/api/v1/organizations/invitations")
      .set("Cookie", ownerCookie)
      .send({
        email: "nobody@invite.test",
        role: "broker",
        teamIds: ["00000000-0000-4000-8000-000000000999"],
      })
      .expect(404);

    const list = await http()
      .get("/api/v1/organizations/invitations")
      .set("Cookie", ownerCookie)
      .expect(200);

    expect(list.body).toStrictEqual([]);
  });

  it("skips a team deleted before the invitation was accepted", async () => {
    const created = await http()
      .post("/api/v1/organizations/invitations")
      .set("Cookie", ownerCookie)
      .send({ email: "late@invite.test", role: "broker", teamIds: [northId] })
      .expect(201);

    await http()
      .delete(`/api/v1/teams/${northId}`)
      .set("Cookie", ownerCookie)
      .expect(204);

    const cookie = await signUpAsRegularUser(app, "late@invite.test");

    await http()
      .post("/api/auth/organization/accept-invitation")
      .set("Cookie", cookie)
      .send({ invitationId: created.body.id })
      .expect(200);

    await http()
      .get("/api/v1/teams/access")
      .set("Cookie", cookie)
      .expect(200, { access: "teams", restricted: true, teams: [] });
  });
});
